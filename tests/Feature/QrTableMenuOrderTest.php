<?php

use App\Models\Admin;
use App\Models\AppSetting;
use App\Models\Category;
use App\Models\MenuItem;
use App\Models\Order;

test('visitor scanning QR link /menu/table={table_name} sees menu with fixed table name and hides kitchen codes', function () {
    AppSetting::setTables(['VIP Lounge', 'Patio 2']);

    $category = Category::create([
        'name' => 'Burgers',
        'type' => 'menu',
    ]);

    MenuItem::create([
        'name' => 'Truffle Smash',
        'category_id' => $category->id,
        'price' => 550,
        'kitchen_code' => 'KOT-SECRET-99',
        'is_available' => true,
    ]);

    // Fixed table name in URL resolves directly to "VIP Lounge"
    $this->get('/menu/table=VIP%20Lounge')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('menu')
            ->where('selectedTable', 'VIP Lounge')
            ->where('hasInvalidTable', false)
            ->has('allDishes', 1)
            ->missing('allDishes.0.kitchen_code')
        );

    // Exact table name in /menu/table=Patio%202 also resolves cleanly
    $this->get('/menu/table=Patio%202')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('menu')
            ->where('selectedTable', 'Patio 2')
            ->where('hasInvalidTable', false)
        );

    // Arbitrary numeric index like /menu/table=1 does NOT randomly map to "VIP Lounge"
    $this->get('/menu/table=1')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('menu')
            ->where('selectedTable', null)
            ->where('hasInvalidTable', true)
        );
});

test('visitor QR order goes directly to kitchen KOT and is visible to admin POS and sales log', function () {
    AppSetting::setTables(['Table 1', 'VIP Booth']);
    AppSetting::setByKey('tax_percentage', '10');

    $category = Category::create([
        'name' => 'Drinks',
        'type' => 'menu',
    ]);

    $dish = MenuItem::create([
        'name' => 'Midnight Cold Brew',
        'category_id' => $category->id,
        'price' => 200,
        'kitchen_code' => 'DRK-01',
        'is_available' => true,
    ]);

    // Unauthenticated guest places order from /menu/table=VIP%20Booth
    $res = $this->postJson('/menu/order', [
        'table_id' => 'VIP Booth',
        'customer_name' => 'Guest Visitor',
        'notes' => 'Less ice please',
        'items' => [
            ['menu_item_id' => $dish->id, 'quantity' => 2],
        ],
    ]);

    $res->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('order.table_number', 'VIP Booth')
        ->assertJsonPath('order.order_type', 'dine_in')
        ->assertJsonPath('order.order_status', 'processing')
        ->assertJsonPath('order.payment_status', 'pending');

    $order = Order::with('items')->first();
    expect($order)->not->toBeNull()
        ->and($order->order_number)->toStartWith('QR-')
        ->and($order->table_number)->toBe('VIP Booth')
        ->and($order->order_status)->toBe('processing')
        ->and($order->payment_status)->toBe('pending')
        ->and($order->subtotal)->toBe(400.0)
        ->and($order->tax_amount)->toBe(40.0)
        ->and($order->total_amount)->toBe(440.0)
        ->and($order->items->first()->kitchen_code)->toBe('DRK-01');

    // Public order status check endpoint works for live guest tracking
    $this->getJson('/menu/order-status/' . $order->order_number)
        ->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('order.order_status', 'processing')
        ->assertJsonPath('order.table_number', 'VIP Booth');

    // Kitchen KOT staff can see the order immediately
    $kitchen = Admin::factory()->create(['role' => 'kitchen']);
    $this->actingAs($kitchen)
        ->get('/kitchen')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('kitchen/index')
            ->has('activeOrders', 1)
            ->where('activeOrders.0.order_number', $order->order_number)
            ->where('activeOrders.0.table_number', 'VIP Booth')
        );

    // Admin POS & Sales Log can also see the QR order
    $admin = Admin::factory()->create(['role' => 'admin']);
    $this->actingAs($admin)
        ->get('/administration-control/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('admin/sales/index')
            ->has('activeOrders', 1)
            ->where('activeOrders.0.order_number', $order->order_number)
        );

    $this->actingAs($admin)
        ->get('/administration-control/sales/log')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('admin/sales/log')
            ->has('orders.data', 1)
            ->where('orders.data.0.order_number', $order->order_number)
        );
});

test('visitor QR order rejects unavailable dishes or invalid tables', function () {
    AppSetting::setTables(['Table 1']);

    $category = Category::create([
        'name' => 'Specials',
        'type' => 'menu',
    ]);

    $unavailableDish = MenuItem::create([
        'name' => 'Sold Out Steak',
        'category_id' => $category->id,
        'price' => 1200,
        'is_available' => false,
    ]);

    // Invalid table rejected
    $this->postJson('/menu/order', [
        'table_id' => 'Unknown Table',
        'items' => [
            ['menu_item_id' => $unavailableDish->id, 'quantity' => 1],
        ],
    ])->assertStatus(422)->assertJsonValidationErrors('table_id');

    // Unavailable dish rejected
    $this->postJson('/menu/order', [
        'table_id' => 'Table 1',
        'items' => [
            ['menu_item_id' => $unavailableDish->id, 'quantity' => 1],
        ],
    ])->assertStatus(422)->assertJsonValidationErrors('items');
});
