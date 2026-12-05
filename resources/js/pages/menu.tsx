import { SurfaceSettings } from '@/components/surface/surface-header';
import SurfaceLayout from '@/components/surface/surface-layout';
import { formatCurrency, showToast } from '@/lib/swal';
import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Bell,
    CheckCircle2,
    ChefHat,
    Clock,
    Loader2,
    MapPin,
    Minus,
    Plus,
    QrCode,
    Receipt,
    Search,
    ShoppingBag,
    Trash2,
    Utensils,
    X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';

interface MenuItem {
    id: number;
    name: string;
    description?: string;
    price: number;
    image_path?: string;
    is_available: boolean;
    is_featured?: boolean;
    category?: {
        id: number;
        name: string;
    };
}

interface MenuCategory {
    id: number;
    name: string;
    description?: string;
    menu_items: MenuItem[];
}

interface CartItem {
    menu_item_id: number;
    name: string;
    image_path?: string;
    unit_price: number;
    quantity: number;
}

interface PlacedOrder {
    order_number: string;
    order_status: 'processing' | 'ready' | 'served' | 'completed' | 'cancelled';
    payment_status: string;
    table_number: string;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    notes?: string;
    created_at: string;
    items: Array<{
        id?: number;
        item_name: string;
        quantity: number;
        unit_price: number;
        total_price: number;
        item_status?: string;
    }>;
}

interface Props {
    settings: SurfaceSettings;
    menuCategories: MenuCategory[];
    allDishes: MenuItem[];
    tables: string[];
    selectedTable?: string | null;
    tableIdParam?: string | null;
    hasInvalidTable?: boolean;
    currency: string;
    taxPercentage: number;
}

const DEFAULT_FALLBACK_IMAGES = [
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCRJZggvezLijFrwuSzgIKkA9FngFa4JmIxEzmBboWeXLcrDepudFnLkwjW40C-7ux15j6qNOGnPvpRIh8urmva2y5Wwi-UUj68XkMgofMssSvj7n4cmXfvpMaxVHKlpsIQsMFbNXvkSn21qKHvmIjf96RQYHRU_GDUo6LOgv6LqdPEm8A95XRFmlaJDTTB2M5ApJ9aSMZ64NvVH9JPlsF30EhNhGzYRajswWEXulMn72jUmCfGlzcBlw',
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDAgx_WRv3kuWUFuNT_Wia142uEUZYtTvie7-4E7aVozFm0HRA-dXviDoaRMcpRGlJlX6fR34IAi6c9iJOC8mgBeyRQP0FQgUP2uQximWxWWaYRDG1dRg-BHc_sohGQFcP9GIejGrZp93hsjNLMBJ_oUblGrTxNzidjyXOlfZ9OMah8LYLo7n8y1DSqi7rguI-skewLi1YLaj6TlviJV02EHc7PUpAmDP4SHhz4FWQMhZKYuOas0gHyyg',
    'https://lh3.googleusercontent.com/aida-public/AB6AXuC2LxGOqn8H8R482FU2ybovgZYVI73qnI0D-7A_qlb48iiZzKd1OqBYVB-Aw_-U_L40FiICYgyno3npqB_bo9E9vTV-vSfji9qvM2ACKrAol3QR-QKucFllf5kneD9Y5Y0Td0_LLHnk1BK2g8Fppq4Bax64oI5uT0Bg6tNDLqBhamGUzO5WGTgKP41S3_CuwMz46Nz98-_c8ch2VcOvJmk1ugwZgJQ7fonJL1LedVQ53seGQHFOvo7N-Q',
    'https://lh3.googleusercontent.com/aida-public/AB6AXuC2_bVlvk1Q4Ba3dX6u6d1yxVzE8kiIZ6E2xlx8ZtxEYUlpCJ9BCu3SX-p4gr2MYdToU92-z_egfMoydPvEEM9lo_qEPATvFGEIispZE0dHgvLm0I_k3d9b2mm4K9_pNAHonyLyma_tnn8v6YNZHHA3OFlK4UO0PydJjf59Dm6GsnCkcQ9koHT0M21mRKaT8MDeWsgemp75RvkAqJIMpceQoyAC_UOJWs-MrT4RyD_rvoR9KZ7KNF8rPA',
];

export default function QrTableMenuPage({
    settings,
    menuCategories,
    allDishes,
    tables,
    selectedTable,
    tableIdParam,
    hasInvalidTable = false,
    currency = '৳',
    taxPercentage = 5,
}: Props) {
    const [activeCategory, setActiveCategory] = useState<number | 'all'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [cart, setCart] = useState<CartItem[]>([]);
    const [isCartOpen, setIsCartOpen] = useState(false);

    // Table from GET route /menu/table={table_id} or fallback dropdown if missing/invalid
    const [manualTable, setManualTable] = useState<string>(selectedTable || tables[0] || '');
    const activeTable = selectedTable || manualTable;
    const isTableLockedFromQr = Boolean(selectedTable);

    // Optional guest checkout fields
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [notes, setNotes] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Placed order live tracker
    const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);

    useEffect(() => {
        if (selectedTable) {
            setManualTable(selectedTable);
        }
    }, [selectedTable]);

    // Poll live kitchen status for the placed QR order
    useEffect(() => {
        if (!placedOrder || placedOrder.order_status === 'completed' || placedOrder.order_status === 'cancelled') {
            return;
        }

        const interval = setInterval(async () => {
            try {
                const res = await fetch(`/menu/order-status/${encodeURIComponent(placedOrder.order_number)}`, {
                    headers: { Accept: 'application/json' },
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.success && data.order) {
                        setPlacedOrder(data.order);
                    }
                }
            } catch {
                // Ignore transient network errors while polling
            }
        }, 10000);

        return () => clearInterval(interval);
    }, [placedOrder]);

    const filteredDishes = useMemo(() => {
        return allDishes.filter((dish) => {
            const matchesCategory = activeCategory === 'all' || dish.category?.id === activeCategory;
            const q = searchQuery.trim().toLowerCase();
            const matchesSearch =
                q === '' ||
                dish.name.toLowerCase().includes(q) ||
                (dish.description || '').toLowerCase().includes(q) ||
                (dish.category?.name || '').toLowerCase().includes(q);
            return matchesCategory && matchesSearch;
        });
    }, [allDishes, activeCategory, searchQuery]);

    const getItemQty = (dishId: number) => cart.find((c) => c.menu_item_id === dishId)?.quantity || 0;

    const addToCart = (dish: MenuItem) => {
        setCart((prev) => {
            const existing = prev.find((item) => item.menu_item_id === dish.id);
            if (existing) {
                return prev.map((item) =>
                    item.menu_item_id === dish.id ? { ...item, quantity: item.quantity + 1 } : item,
                );
            }
            return [
                ...prev,
                {
                    menu_item_id: dish.id,
                    name: dish.name,
                    image_path: dish.image_path,
                    unit_price: dish.price,
                    quantity: 1,
                },
            ];
        });
    };

    const updateQty = (dishId: number, delta: number) => {
        setCart((prev) =>
            prev
                .map((item) => {
                    if (item.menu_item_id !== dishId) return item;
                    const nextQty = item.quantity + delta;
                    return nextQty > 0 ? { ...item, quantity: nextQty } : null;
                })
                .filter(Boolean) as CartItem[],
        );
    };

    const totalCartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
    const subtotal = cart.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
    const taxAmount = Math.round(subtotal * (taxPercentage / 100) * 100) / 100;
    const grandTotal = Math.max(0, subtotal + taxAmount);

    const handlePlaceOrder = (e: React.FormEvent) => {
        e.preventDefault();
        if (cart.length === 0) {
            showToast('Please add at least one dish to your order.', 'warning');
            return;
        }
        if (!activeTable) {
            showToast('Please select a dining table before ordering.', 'warning');
            return;
        }

        setIsSubmitting(true);

        const payload = {
            table_id: selectedTable ? (tableIdParam || selectedTable) : activeTable,
            table_number: activeTable,
            customer_name: customerName.trim() || null,
            customer_phone: customerPhone.trim() || null,
            notes: notes.trim() || null,
            items: cart.map((c) => ({
                menu_item_id: c.menu_item_id,
                quantity: c.quantity,
            })),
        };

        router.post('/menu/order', payload, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: (page) => {
                const flashOrder = (page.props as any)?.flash?.lastPlacedOrder as PlacedOrder | undefined;
                if (flashOrder) {
                    setPlacedOrder(flashOrder);
                }
                setCart([]);
                setNotes('');
                setIsCartOpen(false);
                showToast(`Order sent straight to the kitchen for ${activeTable}!`, 'success');
            },
            onError: (errors) => {
                const firstErr = Object.values(errors || {})[0];
                showToast(typeof firstErr === 'string' ? firstErr : 'Could not submit order. Please try again.', 'error');
            },
            onFinish: () => {
                setIsSubmitting(false);
            },
        });
    };

    const getDishImage = (dish: MenuItem, index: number) => {
        if (dish.image_path) return dish.image_path;
        return DEFAULT_FALLBACK_IMAGES[index % DEFAULT_FALLBACK_IMAGES.length];
    };

    const getStatusBanner = (status: PlacedOrder['order_status']) => {
        switch (status) {
            case 'ready':
                return {
                    label: 'Ready to Serve',
                    desc: 'Your order is ready! Our staff is bringing it to your table.',
                    classes: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                    icon: Bell,
                };
            case 'served':
                return {
                    label: 'Served at Table',
                    desc: 'Enjoy your meal! You can settle the bill with our staff after dining.',
                    classes: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
                    icon: Utensils,
                };
            case 'completed':
                return {
                    label: 'Completed & Paid',
                    desc: 'Thank you for dining with us!',
                    classes: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                    icon: CheckCircle2,
                };
            case 'cancelled':
                return {
                    label: 'Cancelled',
                    desc: 'This order was cancelled. Please ask our staff if you need help.',
                    classes: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
                    icon: AlertTriangle,
                };
            default:
                return {
                    label: 'In Kitchen (Preparing)',
                    desc: 'Your order went straight to the kitchen and is being freshly prepared.',
                    classes: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                    icon: ChefHat,
                };
        }
    };

    return (
        <SurfaceLayout settings={settings} isSubpage={true} backUrl="/" backLabel="Home">
            <Head>
                <title>{`${activeTable ? `${activeTable} • ` : ''}Digital Menu | ${settings.brand_name}`}</title>
            </Head>

            <main className="mx-auto max-w-6xl px-4 pt-24 pb-32 sm:px-6 lg:px-8">
                {/* Table Identity & Ordering Header */}
                <div className="mb-6 rounded-3xl border border-orange-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#1c1b1b]">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-orange-300/60 bg-orange-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-700 dark:border-orange-500/30 dark:text-orange-300">
                                <QrCode className="h-3.5 w-3.5" /> Scan & Order Directly to Kitchen
                            </div>
                            <h1 className="font-montserrat text-2xl font-black tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                                {settings.brand_name} Table Menu
                            </h1>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                                Browse dishes below, add them to your order, and send straight to our kitchen.
                            </p>
                        </div>

                        {/* Table Badge / Selector */}
                        <div className="shrink-0">
                            {isTableLockedFromQr ? (
                                <div className="inline-flex items-center gap-2.5 rounded-2xl border-2 border-orange-500 bg-orange-50 px-4 py-3 text-orange-950 shadow-sm dark:border-orange-500/70 dark:bg-orange-500/15 dark:text-orange-200">
                                    <MapPin className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                                            Your Table
                                        </div>
                                        <div className="text-base font-black leading-tight">{selectedTable}</div>
                                    </div>
                                </div>
                            ) : (
                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-stone-900">
                                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Select Your Table
                                    </label>
                                    <select
                                        value={manualTable}
                                        onChange={(e) => setManualTable(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-white/15 dark:bg-stone-950 dark:text-white"
                                    >
                                        {tables.map((t) => (
                                            <option key={t} value={t}>
                                                {t}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>
                    </div>

                    {hasInvalidTable && (
                        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                            <span>
                                Table "{tableIdParam}" from the QR link was not found. Please pick your table from the dropdown above.
                            </span>
                        </div>
                    )}
                </div>

                {/* Live Placed Order Tracker */}
                {placedOrder && (
                    <div className="mb-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-md dark:border-white/10 dark:bg-[#1c1b1b]">
                        {(() => {
                            const statusInfo = getStatusBanner(placedOrder.order_status);
                            const StatusIcon = statusInfo.icon;
                            return (
                                <div className="space-y-4">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-500 text-white shadow">
                                                <StatusIcon className="h-5 w-5" />
                                            </div>
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="text-base font-black text-slate-900 dark:text-white">
                                                        Order #{placedOrder.order_number}
                                                    </h2>
                                                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">
                                                        {placedOrder.table_number}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    Live kitchen updates refresh automatically every 10 seconds.
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setPlacedOrder(null)}
                                            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-stone-900 dark:text-slate-300 cursor-pointer"
                                        >
                                            <Plus className="h-3.5 w-3.5" /> Order More Items
                                        </button>
                                    </div>

                                    <div className={`flex items-center gap-3 rounded-2xl border p-3.5 ${statusInfo.classes}`}>
                                        <Clock className="h-5 w-5 shrink-0" />
                                        <div>
                                            <div className="text-xs font-black uppercase tracking-wider">{statusInfo.label}</div>
                                            <div className="text-xs opacity-90">{statusInfo.desc}</div>
                                        </div>
                                    </div>

                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-white/10 dark:bg-stone-900/60">
                                        <div className="mb-2 font-bold text-slate-700 dark:text-slate-300">Ordered Items</div>
                                        <div className="space-y-1.5">
                                            {placedOrder.items.map((item, idx) => (
                                                <div key={idx} className="flex justify-between">
                                                    <span className="text-slate-800 dark:text-slate-200">
                                                        <strong>{item.quantity}x</strong> {item.item_name}
                                                    </span>
                                                    <span className="font-bold text-slate-900 dark:text-white">
                                                        {formatCurrency(item.total_price, currency)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="mt-2.5 flex justify-between border-t border-slate-200 pt-2 font-black text-slate-900 dark:border-white/10 dark:text-white">
                                            <span>Total (incl. tax)</span>
                                            <span className="text-orange-600 dark:text-orange-400">
                                                {formatCurrency(placedOrder.total_amount, currency)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                )}

                {/* Search & Category Filters */}
                <div className="mb-6 space-y-4">
                    <div className="relative">
                        <Search className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search dishes, flavors, or categories..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full rounded-2xl border border-slate-300 bg-white py-3 pr-4 pl-11 text-sm text-slate-900 placeholder-slate-400 shadow-sm focus:border-orange-500 focus:outline-none dark:border-white/15 dark:bg-[#1c1b1b] dark:text-white"
                        />
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        <button
                            type="button"
                            onClick={() => setActiveCategory('all')}
                            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                activeCategory === 'all'
                                    ? 'bg-orange-600 text-white shadow-md shadow-orange-500/25'
                                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#1c1b1b] dark:text-slate-200'
                            }`}
                        >
                            All ({allDishes.length})
                        </button>
                        {menuCategories
                            .filter((cat) => (cat.menu_items?.length || 0) > 0)
                            .map((cat) => (
                                <button
                                    type="button"
                                    key={cat.id}
                                    onClick={() => setActiveCategory(cat.id)}
                                    className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                        activeCategory === cat.id
                                            ? 'bg-orange-600 text-white shadow-md shadow-orange-500/25'
                                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#1c1b1b] dark:text-slate-200'
                                    }`}
                                >
                                    {cat.name} ({cat.menu_items.length})
                                </button>
                            ))}
                    </div>
                </div>

                {/* Menu Grid */}
                {filteredDishes.length === 0 ? (
                    <div className="rounded-3xl border border-slate-200 bg-white py-16 text-center dark:border-white/10 dark:bg-[#1c1b1b]">
                        <Utensils className="mx-auto mb-3 h-10 w-10 text-slate-400" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No dishes matched your search.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {filteredDishes.map((dish, idx) => {
                            const qty = getItemQty(dish.id);
                            return (
                                <div
                                    key={dish.id}
                                    className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-all hover:shadow-md dark:border-white/10 dark:bg-[#1c1b1b]"
                                >
                                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-stone-900">
                                        <img
                                            src={getDishImage(dish, idx)}
                                            alt={dish.name}
                                            className="h-full w-full object-cover"
                                        />
                                        {dish.category?.name && (
                                            <span className="absolute top-3 left-3 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                                                {dish.category.name}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-1 flex-col justify-between p-4">
                                        <div>
                                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{dish.name}</h3>
                                            {dish.description && (
                                                <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                                                    {dish.description}
                                                </p>
                                            )}
                                        </div>

                                        <div className="mt-4 flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
                                            <span className="text-base font-black text-orange-600 dark:text-orange-400">
                                                {formatCurrency(dish.price, currency)}
                                            </span>

                                            {qty === 0 ? (
                                                <button
                                                    type="button"
                                                    onClick={() => addToCart(dish)}
                                                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-orange-500 active:scale-95 cursor-pointer"
                                                >
                                                    <Plus className="h-3.5 w-3.5" /> Add
                                                </button>
                                            ) : (
                                                <div className="inline-flex items-center gap-2 rounded-xl border border-orange-500/40 bg-orange-50 px-2 py-1 dark:bg-orange-500/15">
                                                    <button
                                                        type="button"
                                                        onClick={() => updateQty(dish.id, -1)}
                                                        className="rounded-lg p-1 text-orange-700 hover:bg-orange-200/60 dark:text-orange-300 dark:hover:bg-orange-500/20 cursor-pointer"
                                                    >
                                                        <Minus className="h-3.5 w-3.5" />
                                                    </button>
                                                    <span className="min-w-[1.25rem] text-center text-xs font-black text-orange-900 dark:text-orange-200">
                                                        {qty}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => updateQty(dish.id, 1)}
                                                        className="rounded-lg p-1 text-orange-700 hover:bg-orange-200/60 dark:text-orange-300 dark:hover:bg-orange-500/20 cursor-pointer"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Sticky Bottom Order Bar */}
            {totalCartCount > 0 && (
                <div className="fixed inset-x-0 bottom-4 z-40 mx-auto max-w-2xl px-4">
                    <button
                        type="button"
                        onClick={() => setIsCartOpen(true)}
                        className="flex w-full items-center justify-between rounded-2xl bg-orange-600 px-5 py-3.5 text-white shadow-2xl shadow-orange-600/30 transition-all hover:bg-orange-500 active:scale-[0.99] cursor-pointer"
                    >
                        <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-sm font-black">
                                {totalCartCount}
                            </span>
                            <div className="text-left">
                                <div className="text-xs font-bold uppercase tracking-wider opacity-90">
                                    {activeTable || 'Your Order'}
                                </div>
                                <div className="text-sm font-black">Review & Send to Kitchen</div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 text-base font-black">
                            <span>{formatCurrency(grandTotal, currency)}</span>
                            <ShoppingBag className="h-5 w-5" />
                        </div>
                    </button>
                </div>
            )}

            {/* Order Review & Checkout Modal */}
            {isCartOpen && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
                    <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-white/10 dark:bg-[#1c1b1b]">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/10">
                            <div className="flex items-center gap-2.5">
                                <Receipt className="h-5 w-5 text-orange-500" />
                                <div>
                                    <h3 className="text-base font-black text-slate-900 dark:text-white">Confirm Your Order</h3>
                                    <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                                        Table: {activeTable}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsCartOpen(false)}
                                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handlePlaceOrder} className="flex-1 overflow-y-auto p-5 space-y-4">
                            {/* Cart Items */}
                            <div className="space-y-2">
                                {cart.map((item) => (
                                    <div
                                        key={item.menu_item_id}
                                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-stone-900"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.name}</div>
                                            <div className="text-xs text-slate-500 dark:text-slate-400">
                                                {formatCurrency(item.unit_price, currency)} × {item.quantity} ={' '}
                                                <strong className="text-slate-800 dark:text-slate-200">
                                                    {formatCurrency(item.unit_price * item.quantity, currency)}
                                                </strong>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => updateQty(item.menu_item_id, -1)}
                                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 dark:border-white/10 dark:bg-stone-800 dark:text-slate-200 cursor-pointer"
                                            >
                                                <Minus className="h-3.5 w-3.5" />
                                            </button>
                                            <span className="w-6 text-center text-xs font-black">{item.quantity}</span>
                                            <button
                                                type="button"
                                                onClick={() => updateQty(item.menu_item_id, 1)}
                                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 dark:border-white/10 dark:bg-stone-800 dark:text-slate-200 cursor-pointer"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => updateQty(item.menu_item_id, -item.quantity)}
                                                className="ml-1 rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                                title="Remove"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Optional Guest Info & Notes */}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                                        Your Name (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Alex"
                                        value={customerName}
                                        onChange={(e) => setCustomerName(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-stone-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                                        Phone (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="Optional"
                                        value={customerPhone}
                                        onChange={(e) => setCustomerPhone(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-stone-900 dark:text-white"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                                    Cooking Instructions / Notes (Optional)
                                </label>
                                <textarea
                                    rows={2}
                                    placeholder="e.g. Less spicy, extra sauce, no onions..."
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-stone-900 dark:text-white"
                                />
                            </div>

                            {/* Summary */}
                            <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-white/10 dark:bg-stone-900">
                                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                    <span>Subtotal</span>
                                    <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(subtotal, currency)}</span>
                                </div>
                                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                    <span>VAT / Tax ({taxPercentage}%)</span>
                                    <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(taxAmount, currency)}</span>
                                </div>
                                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-black text-slate-900 dark:border-white/10 dark:text-white">
                                    <span>Total</span>
                                    <span className="text-orange-600 dark:text-orange-400">{formatCurrency(grandTotal, currency)}</span>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isSubmitting || cart.length === 0}
                                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-sm font-black text-white shadow-lg shadow-orange-600/25 transition-all hover:bg-orange-500 active:scale-95 disabled:opacity-50 cursor-pointer"
                            >
                                {isSubmitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        <span>Sending to Kitchen...</span>
                                    </>
                                ) : (
                                    <>
                                        <ChefHat className="h-4 w-4" />
                                        <span>Place Order to Kitchen ({activeTable})</span>
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </SurfaceLayout>
    );
}
