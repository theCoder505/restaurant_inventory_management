import { showToast } from '@/lib/swal';
import { Check, Copy, Download, ExternalLink, Trash2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface TableQrCardProps {
    index: number;
    tableName: string;
    canRemove: boolean;
    onNameChange: (value: string) => void;
    onRemove: () => void;
}

export const sanitizeTableName = (value: string): string => {
    return value.replace(/[^\p{L}\p{N} _-]/gu, '');
};

export default function TableQrCard({
    index,
    tableName,
    canRemove,
    onNameChange,
    onRemove,
}: TableQrCardProps) {
    const [qrDataUrl, setQrDataUrl] = useState<string>('');
    const [copied, setCopied] = useState(false);

    const cleanName = tableName.trim();
    const relativePath = cleanName ? `/menu/table=${encodeURIComponent(cleanName)}` : '';
    const displayPath = cleanName ? `/menu/table=${cleanName}` : 'Enter a table name';
    const fullUrl =
        cleanName && typeof window !== 'undefined'
            ? `${window.location.origin}${relativePath}`
            : relativePath;

    useEffect(() => {
        if (!fullUrl) {
            setQrDataUrl('');
            return;
        }

        let active = true;
        QRCode.toDataURL(fullUrl, {
            width: 240,
            margin: 1,
            color: {
                dark: '#0f172a',
                light: '#ffffff',
            },
        })
            .then((url) => {
                if (active) setQrDataUrl(url);
            })
            .catch(() => {
                // Ignore QR generation error
            });
        return () => {
            active = false;
        };
    }, [fullUrl]);

    const handleInputChange = (rawValue: string) => {
        const sanitized = sanitizeTableName(rawValue);
        if (sanitized !== rawValue) {
            showToast('URL-unsafe characters like / ? & = # are not allowed in table names.', 'warning');
        }
        onNameChange(sanitized);
    };

    const handleCopy = () => {
        if (!fullUrl || !navigator.clipboard) return;
        navigator.clipboard.writeText(fullUrl);
        setCopied(true);
        showToast(`Copied QR link for ${cleanName}`, 'success');
        setTimeout(() => setCopied(false), 2000);
    };

    const handleDownloadQr = () => {
        if (!qrDataUrl || !cleanName) return;
        const link = document.createElement('a');
        const safeName = cleanName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        link.href = qrDataUrl;
        link.download = `qr-${safeName || `table-${index + 1}`}.png`;
        link.click();
    };

    return (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-[11px] font-black text-amber-600 dark:text-amber-400">
                    {index + 1}
                </span>
                <input
                    type="text"
                    required
                    maxLength={50}
                    placeholder={`Table ${index + 1}`}
                    value={tableName}
                    onChange={(e) => handleInputChange(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                    type="button"
                    onClick={onRemove}
                    disabled={!canRemove}
                    title={!canRemove ? 'At least one table is required' : 'Remove table'}
                    className="rounded-lg p-1.5 text-rose-500 transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                    <Trash2 className="h-4 w-4" />
                </button>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1">
                    {qrDataUrl ? (
                        <img
                            src={qrDataUrl}
                            alt={`QR Code for ${cleanName}`}
                            className="h-full w-full object-contain"
                        />
                    ) : (
                        <span className="text-center text-[10px] text-slate-400">No Name</span>
                    )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                    <div
                        className="truncate font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400"
                        title={fullUrl || displayPath}
                    >
                        {displayPath}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={handleCopy}
                            disabled={!fullUrl}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                            title="Copy QR Menu URL"
                        >
                            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                            <span>{copied ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleDownloadQr}
                            disabled={!qrDataUrl}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                            title="Download QR PNG"
                        >
                            <Download className="h-3 w-3" />
                            <span>PNG</span>
                        </button>
                        {relativePath ? (
                            <a
                                href={relativePath}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                                title="Open Visitor Menu for this Table"
                            >
                                <ExternalLink className="h-3 w-3" />
                                <span>Open</span>
                            </a>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
}
