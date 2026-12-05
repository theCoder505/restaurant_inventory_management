<?php

namespace App\Models;

use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AppSetting extends Model
{
    use HasFactory;

    protected $fillable = ['key', 'value'];

    public const DEFAULT_TABLES = [
        'Table 1',
        'Table 2',
        'Table 3',
        'Table 4',
        'Table 5',
    ];

    public static function getByKey(string $key, ?string $default = null): ?string
    {
        $setting = static::where('key', $key)->first();
        return $setting ? $setting->value : $default;
    }

    public static function setByKey(string $key, ?string $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
    }

    public static function getAllSettings(): array
    {
        return static::pluck('value', 'key')->toArray();
    }

    /**
     * Get the configured week start day as CarbonInterface constant (0-6).
     * Defaults to Saturday.
     */
    public static function getWeekStartDay(): int
    {
        $day = strtolower(static::getByKey('week_start_day', 'saturday'));
        return match ($day) {
            'sunday' => CarbonInterface::SUNDAY,
            'monday' => CarbonInterface::MONDAY,
            'tuesday' => CarbonInterface::TUESDAY,
            'wednesday' => CarbonInterface::WEDNESDAY,
            'thursday' => CarbonInterface::THURSDAY,
            'friday' => CarbonInterface::FRIDAY,
            default => CarbonInterface::SATURDAY,
        };
    }

    /**
     * Calculate start and end date for a given week based on the configured week_start_day.
     */
    public static function getWeekRange(?Carbon $date = null): array
    {
        $baseDate = $date ? $date->copy() : now();
        $startDay = static::getWeekStartDay();
        $endDay = ($startDay + 6) % 7;

        return [
            $baseDate->copy()->startOfWeek($startDay)->startOfDay(),
            $baseDate->copy()->endOfWeek($endDay)->endOfDay(),
        ];
    }

    /**
     * Get the configured dining table names for POS dine-in ordering.
     *
     * @return array<int, string>
     */
    public static function getTables(): array
    {
        $raw = static::getByKey('restaurant_tables');

        if ($raw === null || trim($raw) === '') {
            return self::DEFAULT_TABLES;
        }

        $decoded = json_decode($raw, true);

        if (!is_array($decoded)) {
            $decoded = preg_split('/[\r\n,]+/', $raw) ?: [];
        }

        $tables = array_values(array_unique(array_filter(
            array_map(static fn ($name) => trim((string) $name), $decoded),
            static fn ($name) => $name !== ''
        )));

        return count($tables) > 0 ? $tables : self::DEFAULT_TABLES;
    }

    /**
     * Persist the configured dining table names.
     *
     * @param array<int, mixed> $tables
     * @return array<int, string>
     */
    public static function setTables(array $tables): array
    {
        $cleaned = array_values(array_unique(array_filter(
            array_map(static fn ($name) => trim((string) $name), $tables),
            static fn ($name) => $name !== ''
        )));

        static::setByKey('restaurant_tables', json_encode($cleaned));

        return $cleaned;
    }
}
