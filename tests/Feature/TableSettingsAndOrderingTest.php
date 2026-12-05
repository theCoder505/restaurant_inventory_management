<?php

use App\Models\Admin;
use App\Models\AppSetting;
use App\Models\Category;
use App\Models\MenuItem;
use App\Models\Order;

test('admin can view and update configured dining tables in settings', function () {
    $admin = Admin::factory()->create();
    $this->actingAs($admin);

    $this->get('/administration-control/settings')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('admin/settings/index')
            ->where('settings.tables', AppSetting::DEFAULT_TABLES)
        );

    $response = $this->post('/administration-control/settings', [
        'brand_name' => 'Nocturne',
        'phone' => '+8801700000000',
        'email' => 'contact@restaurant.com',
        'notification_email' => 'admin@restaurant.com',
        'default_currency' => '৳',
        'tax_percentage' => '5.0',
        'expiry_warning_threshold' => '80',
        'tables' => ['VIP Lounge', 'Window Booth', 'Rooftop 1', 'VIP Lounge'],
    ]);

    $response->assertRedirect();

    expect(AppSetting::getTables())->toBe([
        'VIP Lounge',
        'Window Booth',
        'Rooftop 1',
    ]);

    // Problematic URL characters like / ? & are rejected
    $this->post('/administration-control/settings', [
        'brand_name' => 'Nocturne',
        'phone' => '+8801700000000',
        'email' => 'contact@restaurant.com',
        'notification_email' => 'admin@restaurant.com',
        'default_currency' => '৳',
        'tax_percentage' => '5.0',
        'expiry_warning_threshold' => '80',
        'tables' => ['VIP/1?foo=bar&baz'],
    ])->assertSessionHasErrors('tables.0');
});

test('sales pos receives configured tables and validates dine-in table against configured list', function () {
    $admin = Admin::factory()->create();
    $this->actingAs($admin);

    AppSetting::setTables(['Table A', 'VIP 1']);

    $category = Category::create([
        'name' => 'Mains',
        'type' => 'menu',
    ]);

    $dish = MenuItem::create([
        'name' => 'Signature Burger',
        'category_id' => $category->id,
        'price' => 450,
        'is_available' => true,
    ]);

    $this->get('/administration-control/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('admin/sales/index')
            ->where('tables', ['Table A', 'VIP 1'])
        );

    // Valid configured table succeeds
    $this->post('/administration-control/sales', [
        'order_type' => 'dine_in',
        'table_number' => 'VIP 1',
        'items' => [
            ['menu_item_id' => $dish->id, 'quantity' => 2],
        ],
    ])->assertRedirect();

    expect(Order::where('table_number', 'VIP 1')->count())->toBe(1);

    // Unconfigured / typed table is rejected for dine-in
    $this->post('/administration-control/sales', [
        'order_type' => 'dine_in',
        'table_number' => 'Random Typed Table',
        'items' => [
            ['menu_item_id' => $dish->id, 'quantity' => 1],
        ],
    ])->assertSessionHasErrors('table_number');

    // Takeaway ignores table_number and stores null
    $this->post('/administration-control/sales', [
        'order_type' => 'takeaway',
        'table_number' => 'VIP 1',
        'items' => [
            ['menu_item_id' => $dish->id, 'quantity' => 1],
        ],
    ])->assertRedirect();

    $takeawayOrder = Order::where('order_type', 'takeaway')->first();
    expect($takeawayOrder)->not->toBeNull()
        ->and($takeawayOrder->table_number)->toBeNull();
});
