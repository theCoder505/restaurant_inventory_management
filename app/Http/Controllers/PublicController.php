<?php

namespace App\Http\Controllers;

use App\Models\AppSetting;
use App\Models\Category;
use App\Models\MenuItem;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Review;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class PublicController extends Controller
{
    /**
     * Helper to prepare standard settings payload.
     */
    protected function getSettingsPayload(): array
    {
        $settings = AppSetting::getAllSettings();

        return [
            'brand_name' => $settings['brand_name'] ?? 'NOCTURNE',
            'brand_logo' => $settings['brand_logo'] ?? null,
            'brand_logo_dark' => $settings['brand_logo_dark'] ?? ($settings['brand_logo'] ?? null),
            'brand_icon' => $settings['brand_icon'] ?? null,
            'header_white_logo' => !isset($settings['header_white_logo']) || in_array($settings['header_white_logo'], ['1', 'true', true, 1], true),
            'tagline' => $settings['tagline'] ?? 'CRAVINGS NEVER SLEEP',
            'about_text' => $settings['about_text'] ?? 'Step into a world where culinary excellence meets nightlife seduction. Nocturne isn\'t just a meal; it\'s a sensory experience designed for those who thrive when the sun goes down.',
            'phone' => $settings['phone'] ?? '+8801712345678',
            'whatsapp_number' => $settings['whatsapp_number'] ?? ($settings['phone'] ?? '+8801712345678'),
            'enable_whatsapp' => !isset($settings['enable_whatsapp']) || in_array($settings['enable_whatsapp'], ['1', 'true', true, 1], true),
            'email' => $settings['email'] ?? 'contact@restaurant.com',
            'address' => $settings['address'] ?? '889 Midnight Ave, Suite B, Downtown District',
            'opening_hours' => $settings['opening_hours'] ?? "Saturday - Wednesday: 8:00 PM - 4:00 AM\nThursday - Friday: 8:00 PM - 6:00 AM",
            'logo_url' => $settings['logo_url'] ?? null,
            'default_currency' => $settings['default_currency'] ?? '৳',
            'week_start_day' => $settings['week_start_day'] ?? 'saturday',
            'google_maps_embed' => $settings['google_maps_embed'] ?? '',
            'social_facebook' => $settings['social_facebook'] ?? 'https://facebook.com',
            'social_instagram' => $settings['social_instagram'] ?? 'https://instagram.com',
            'social_twitter' => $settings['social_twitter'] ?? 'https://twitter.com',
            'terms_conditions' => $settings['terms_conditions'] ?? '1. Prices include applicable taxes unless specified otherwise. 2. Please notify staff of food allergies before placing orders.',
            'privacy_policy' => $settings['privacy_policy'] ?? 'We respect your privacy and process customer order information strictly for billing, preparation, and delivery purposes.',
            'footer_text' => $settings['footer_text'] ?? '© 2026 NOCTURNE AFTER HOURS. All Rights Reserved.',
            // Surface landing background images
            'hero_bg_image' => $settings['hero_bg_image'] ?? null,
            'atmosphere_image' => $settings['atmosphere_image'] ?? null,
            'vip_lounge_image' => $settings['vip_lounge_image'] ?? null,
        ];
    }

    /**
     * Display the public restaurant landing page.
     */
    public function index(): Response
    {
        $menuCategories = Category::where('type', 'menu')
            ->with(['menuItems' => function ($query) {
                $query->where('is_available', true)->with(['category', 'recipes.inventoryItem']);
            }])
            ->get();

        $featuredItems = MenuItem::where('is_available', true)
            ->where('is_featured', true)
            ->with(['category', 'recipes.inventoryItem'])
            ->get();

        // If no featured items are explicitly marked, grab the first 4 available dishes as highlights
        if ($featuredItems->isEmpty()) {
            $featuredItems = MenuItem::where('is_available', true)
                ->with(['category', 'recipes.inventoryItem'])
                ->take(4)
                ->get();
        }

        // Fetch dynamic reviews from database with fallback
        try {
            $reviews = Review::where('is_active', true)
                ->orderBy('order_index', 'asc')
                ->get();
        } catch (\Exception $e) {
            $reviews = collect();
        }

        if ($reviews->isEmpty()) {
            $reviews = collect([
                ['customer_name' => 'John D.', 'customer_title' => 'Verified Diner • Night Owl', 'avatar_initials' => 'JD', 'rating' => 5, 'comment' => 'The best burger I\'ve had at 3 AM. It doesn\'t feel like regular fast food—it feels like a complete gastronomic event. Fresh, piping hot, and full of rich flavor.'],
                ['customer_name' => 'Sarah M.', 'customer_title' => 'Verified Diner • Creative Director', 'avatar_initials' => 'SM', 'rating' => 5, 'comment' => 'Finally, a restaurant that takes delivery and midnight recipes seriously. The truffle fries were still crispy and the brioche burger buns were toasted to perfection.'],
                ['customer_name' => 'Tanvir Ahmed', 'customer_title' => 'VIP Lounge Member', 'avatar_initials' => 'TA', 'rating' => 5, 'comment' => 'The Wagyu Smash Burger paired with their secret sauce is legendary. Delivered in 14 minutes with thermal lock packaging intact. Truly impressive speed and quality.'],
                ['customer_name' => 'Elena Rostova', 'customer_title' => 'Food & Lifestyle Critic', 'avatar_initials' => 'ER', 'rating' => 5, 'comment' => 'An after-hours atmosphere unlike any other in the city. The ambient neon aesthetic, pulsating beats, and artisanal culinary recipes make this our team\'s midnight headquarters.'],
                ['customer_name' => 'Rashid Karim', 'customer_title' => 'Tech Founder • Midnight Diner', 'avatar_initials' => 'RK', 'rating' => 4, 'comment' => 'Exceptional artisan pizza crust with authentic charred edges. Delivery was slightly delayed during peak Friday midnight rush, but the flavor was 100% worth every single minute.'],
                ['customer_name' => 'Ayesha Siddiqua', 'customer_title' => 'Verified Gourmet Foodie', 'avatar_initials' => 'AS', 'rating' => 5, 'comment' => 'The Smoked Brisket Sandwich with spicy chimichurri sauce is an absolute masterpiece. You can tell they use prime aged cuts and real hickory smoke.'],
                ['customer_name' => 'Marcus Vance', 'customer_title' => 'Music Producer', 'avatar_initials' => 'MV', 'rating' => 5, 'comment' => 'Ordered for our late-night studio session at 2:30 AM. Everything was piping hot, beautifully presented, and energized the entire crew. Unbeatable nocturnal service.'],
                ['customer_name' => 'Nabila Chowdhury', 'customer_title' => 'Regular Patron', 'avatar_initials' => 'NC', 'rating' => 5, 'comment' => 'The physical lounge is stunning and the WhatsApp ordering process is seamless. The Korean Glazed Chicken wings have just the right amount of fiery sweetness.'],
                ['customer_name' => 'David Sterling', 'customer_title' => 'Executive Chef Enthusiast', 'avatar_initials' => 'DS', 'rating' => 5, 'comment' => 'The attention to detail in their recipes is second to none. Perfectly balanced marinades, high heat sear marks, and gourmet ingredients that elevate midnight fast food.'],
                ['customer_name' => 'Zubair Hossain', 'customer_title' => 'Elite Syndicate Member', 'avatar_initials' => 'ZH', 'rating' => 5, 'comment' => 'Membership perks are real—priority dispatch routing, exclusive off-menu tastings, and reserved table seating. The gold standard for night owls in Dhaka.'],
            ]);
        }

        // Conceal kitchen codes from surface web visitors
        $menuCategories->each(function ($cat) {
            $cat->menuItems->makeHidden(['kitchen_code']);
        });
        $featuredItems->makeHidden(['kitchen_code']);

        return Inertia::render('welcome', [
            'settings' => $this->getSettingsPayload(),
            'menuCategories' => $menuCategories,
            'featuredItems' => $featuredItems,
            'reviews' => $reviews,
        ]);
    }

    /**
     * Display all recipes collection page.
     */
    public function recipes(): Response
    {
        $menuCategories = Category::where('type', 'menu')
            ->with(['menuItems' => function ($query) {
                $query->where('is_available', true)->with(['category', 'recipes.inventoryItem']);
            }])
            ->get();

        $allDishes = MenuItem::where('is_available', true)
            ->with(['category', 'recipes.inventoryItem'])
            ->orderBy('id', 'desc')
            ->get();

        // Conceal kitchen codes from surface web visitors
        $menuCategories->each(function ($cat) {
            $cat->menuItems->makeHidden(['kitchen_code']);
        });
        $allDishes->makeHidden(['kitchen_code']);

        return Inertia::render('recipes', [
            'settings' => $this->getSettingsPayload(),
            'menuCategories' => $menuCategories,
            'allDishes' => $allDishes,
        ]);
    }

    /**
     * Display a specific recipe / dish detail page.
     */
    public function recipeDetail(MenuItem $menuItem, ?string $slug = null): Response
    {
        // Eager load category and recipe ingredients with inventory items
        $menuItem->load(['category', 'recipes.inventoryItem']);
        $menuItem->makeHidden(['kitchen_code']);

        // Fetch related dishes from the same category or general available dishes
        $relatedItems = MenuItem::where('category_id', $menuItem->category_id)
            ->where('id', '!=', $menuItem->id)
            ->where('is_available', true)
            ->with(['category', 'recipes.inventoryItem'])
            ->take(3)
            ->get();

        if ($relatedItems->isEmpty()) {
            $relatedItems = MenuItem::where('id', '!=', $menuItem->id)
                ->where('is_available', true)
                ->with(['category', 'recipes.inventoryItem'])
                ->take(3)
                ->get();
        }

        $relatedItems->makeHidden(['kitchen_code']);

        return Inertia::render('recipe-detail', [
            'item' => $menuItem,
            'relatedItems' => $relatedItems,
            'settings' => $this->getSettingsPayload(),
        ]);
    }

    /**
     * Display the public QR table menu and self-ordering page.
     * Supports /menu/table={table_id} or /menu?table={table_id}.
     */
    public function tableMenu(?string $tableId = null, Request $request): Response
    {
        $rawTableId = $tableId ?? $request->query('table');
        $resolvedTable = AppSetting::resolveTableIdentifier($rawTableId);
        $tables = AppSetting::getTables();

        $menuCategories = Category::where('type', 'menu')
            ->with(['menuItems' => function ($query) {
                $query->where('is_available', true)->with(['category']);
            }])
            ->get();

        $allDishes = MenuItem::where('is_available', true)
            ->with(['category'])
            ->orderBy('category_id')
            ->orderBy('name')
            ->get();

        // Conceal kitchen codes from surface web visitors
        $menuCategories->each(function ($cat) {
            $cat->menuItems->makeHidden(['kitchen_code']);
        });
        $allDishes->makeHidden(['kitchen_code']);

        $currency = AppSetting::getByKey('default_currency', '৳');
        $taxPercentage = (float) AppSetting::getByKey('tax_percentage', '5.0');

        return Inertia::render('menu', [
            'settings' => $this->getSettingsPayload(),
            'menuCategories' => $menuCategories,
            'allDishes' => $allDishes,
            'tables' => $tables,
            'selectedTable' => $resolvedTable,
            'tableIdParam' => $rawTableId,
            'hasInvalidTable' => $rawTableId !== null && trim((string) $rawTableId) !== '' && $resolvedTable === null,
            'currency' => $currency,
            'taxPercentage' => $taxPercentage,
        ]);
    }

    /**
     * Submit a visitor QR self-order directly to the Kitchen KOT and Admin POS queue.
     */
    public function placeQrOrder(Request $request)
    {
        $validated = $request->validate([
            'table_id' => 'nullable|string|max:100',
            'table_number' => 'nullable|string|max:50',
            'customer_name' => 'nullable|string|max:255',
            'customer_phone' => 'nullable|string|max:50',
            'notes' => 'nullable|string|max:500',
            'items' => 'required|array|min:1',
            'items.*.menu_item_id' => 'required|exists:menu_items,id',
            'items.*.quantity' => 'required|integer|min:1|max:50',
        ]);

        $rawTable = $validated['table_id'] ?? $validated['table_number'] ?? null;
        $resolvedTable = AppSetting::resolveTableIdentifier($rawTable);

        if (!$resolvedTable) {
            throw ValidationException::withMessages([
                'table_id' => 'Invalid or missing dining table. Please scan a valid table QR code or select a table.',
            ]);
        }

        $order = DB::transaction(function () use ($validated, $resolvedTable) {
            $orderNumber = 'QR-' . date('Ymd') . '-' . str_pad((string) mt_rand(1, 9999), 4, '0', STR_PAD_LEFT);
            $subtotal = 0;
            $orderItemsData = [];

            foreach ($validated['items'] as $item) {
                $menuItem = MenuItem::where('id', $item['menu_item_id'])
                    ->where('is_available', true)
                    ->first();

                if (!$menuItem) {
                    throw ValidationException::withMessages([
                        'items' => 'One or more selected dishes are currently unavailable.',
                    ]);
                }

                $linePrice = $menuItem->price * $item['quantity'];
                $subtotal += $linePrice;

                $orderItemsData[] = [
                    'menu_item_id' => $menuItem->id,
                    'kitchen_code' => $menuItem->kitchen_code,
                    'item_name' => $menuItem->name,
                    'quantity' => $item['quantity'],
                    'unit_price' => $menuItem->price,
                    'total_price' => $linePrice,
                ];
            }

            $taxRate = (float) AppSetting::getByKey('tax_percentage', '5.0') / 100;
            $taxAmount = round($subtotal * $taxRate, 2);
            $totalAmount = max(0, $subtotal + $taxAmount);

            $newOrder = Order::create([
                'order_number' => $orderNumber,
                'order_type' => 'dine_in',
                'order_status' => 'processing',
                'table_number' => $resolvedTable,
                'customer_name' => !empty($validated['customer_name']) ? trim($validated['customer_name']) : null,
                'customer_phone' => !empty($validated['customer_phone']) ? trim($validated['customer_phone']) : null,
                'subtotal' => $subtotal,
                'tax_amount' => $taxAmount,
                'discount_amount' => 0,
                'total_amount' => $totalAmount,
                'payment_method' => 'cash',
                'payment_status' => 'pending',
                'notes' => !empty($validated['notes']) ? trim($validated['notes']) : null,
                'created_by' => null,
            ]);

            foreach ($orderItemsData as $itemData) {
                OrderItem::create([
                    'order_id' => $newOrder->id,
                    'menu_item_id' => $itemData['menu_item_id'],
                    'kitchen_code' => $itemData['kitchen_code'],
                    'item_name' => $itemData['item_name'],
                    'quantity' => $itemData['quantity'],
                    'item_status' => 'processing',
                    'unit_price' => $itemData['unit_price'],
                    'total_price' => $itemData['total_price'],
                ]);
            }

            AuditLogService::log(
                "QR Table Order {$orderNumber} placed for {$resolvedTable} (Total: {$totalAmount}) sent to Kitchen KOT",
                'sales'
            );

            return $newOrder->load('items');
        });

        $order->items->makeHidden(['kitchen_code']);

        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'message' => "Order #{$order->order_number} sent to the kitchen for {$resolvedTable}!",
                'order' => $order,
            ]);
        }

        return redirect()->back()->with([
            'success' => "Order #{$order->order_number} sent to the kitchen for {$resolvedTable}!",
            'lastPlacedOrder' => $order->toArray(),
        ]);
    }

    /**
     * Public status check endpoint so a QR guest can track live kitchen progress for their order.
     */
    public function checkOrderStatus(string $orderNumber): JsonResponse
    {
        $order = Order::with('items')
            ->where('order_number', $orderNumber)
            ->first();

        if (!$order) {
            return response()->json([
                'success' => false,
                'message' => 'Order not found.',
            ], 404);
        }

        $order->items->makeHidden(['kitchen_code']);

        return response()->json([
            'success' => true,
            'order' => [
                'order_number' => $order->order_number,
                'order_status' => $order->order_status,
                'payment_status' => $order->payment_status,
                'table_number' => $order->table_number,
                'subtotal' => $order->subtotal,
                'tax_amount' => $order->tax_amount,
                'total_amount' => $order->total_amount,
                'notes' => $order->notes,
                'created_at' => $order->created_at,
                'items' => $order->items,
            ],
        ]);
    }
}
