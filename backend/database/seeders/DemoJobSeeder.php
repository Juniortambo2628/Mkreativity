<?php

namespace Database\Seeders;

use App\Models\Brief;
use App\Models\CallSheetItem;
use App\Models\Extra;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\MoodBoard;
use App\Models\MoodItem;
use App\Models\ShortlistOption;
use App\Models\User;
use App\Support\MoodExamples;
use Illuminate\Database\Seeder;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * An invented job to try things with: the prototype's Coastal Linen lookbook.
 * Every name, number and address here is made up. Not run on deploy:
 *   php artisan db:seed --class=DemoJobSeeder
 * It belongs to the admin (OKJT_ADMIN_EMAIL), after DatabaseSeeder has run.
 */
class DemoJobSeeder extends Seeder
{
    public function run(): void
    {
        $owner = User::where('email', config('admin.email'))->first();
        $account = $owner?->ownedAccount();
        if (! $account) {
            $this->command?->warn('Run the DatabaseSeeder first: the demo job belongs to the admin.');

            return;
        }

        $job = Job::firstOrCreate(['slug' => 'coastal-linen-demo'], ['name' => 'Coastal Linen (example)', 'status' => 'active', 'account_id' => $account->id]);
        $owner->setRoleIn($job, config('okjt.roles.owner'));

        CurrentWorkspace::run($job, function () use ($owner) {
            Brief::updateOrCreate([], [
                'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03', 'location' => 'Diani',
                'brief' => 'The summer lookbook: linen shirts and evening wear by the sea. Natural light, relaxed and warm.',
                'purpose' => 'Example: adverts for Coastal Linen’s summer collection, on its own pages and in paid adverts.',
                'platforms' => ['Instagram', 'TikTok', 'Website'], 'countries' => ['Kenya'],
                'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30', 'paid_promotion' => true, 'exclusive' => false,
                'renewal_percent' => 110,
            ]);

            if (JobPerson::count() === 0) {
                foreach ([
                    ['name' => 'Coastal Linen', 'part' => 'brand', 'day_rate' => 0, 'usage_fee' => 0],
                    ['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'],
                    ['name' => 'Brian K.', 'part' => 'model', 'email' => 'brian@example.com', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'],
                    ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'email' => 'nia@example.com', 'day_rate' => 30000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'],
                ] as $person) {
                    JobPerson::create($person);
                }
            }
            // The photographer is the contact on set (an invented number).
            $nia = JobPerson::where('name', 'Nia W.')->first();
            if ($nia && ! $nia->phone) {
                $nia->update(['phone' => '0712 345 902']);
            }
            $brief = Brief::first();
            if ($nia && $brief && ! $brief->on_set_contact_id) {
                $brief->update(['on_set_contact_id' => $nia->id]);
            }

            // The models' releases: photos and their names, no AI copies.
            foreach (JobPerson::where('part', 'model')->get() as $model) {
                if (empty($model->media)) {
                    $model->update(['media' => ['photo', 'name']]);
                }
            }

            // No music; the place, cleared with the owner's permission (an example link).
            if (Extra::count() === 0) {
                Extra::create([
                    'kind' => 'place', 'name' => 'A private beach house', 'detail' => 'Diani: the terrace, the pool deck and Villa 2',
                    'chosen_by_person_id' => JobPerson::where('part', 'brand')->value('id'), 'status' => 'clear',
                    'proof_link' => 'https://example.com/permission/beach-house', 'proof_note' => 'Example: written permission from the owner.',
                    'cleared_by' => $owner->id, 'cleared_at' => '2026-12-17 10:00',
                ]);
            }

            // Before the shoot: the places considered (the beach house chosen and on the brief), and a mood board link.
            if (ShortlistOption::count() === 0) {
                ShortlistOption::create(['kind' => 'location', 'name' => 'A private beach house, Diani', 'detail' => 'Example: evening light on the terrace and the pool deck',
                    'status' => 'chosen', 'decision_note' => 'The brand liked the light', 'added_by' => $owner->id, 'decided_by' => $owner->id, 'decided_at' => '2026-12-12 11:00', 'used_at' => '2026-12-12 11:05']);
                ShortlistOption::create(['kind' => 'location', 'name' => 'A rooftop in Westlands', 'detail' => 'Example: city views, but no sea', 'added_by' => $owner->id]);
            }
            if (MoodItem::count() === 0) {
                $look = MoodBoard::create(['name' => MoodBoard::FIRST, 'shared_at' => now()]);
                foreach ([
                    ['kind' => 'section', 'caption' => 'Example: the look', 'tone' => 'plain', 'x' => 20, 'y' => 20, 'w' => 1560, 'h' => 620, 'z' => 0],
                    ['kind' => 'palette', 'caption' => 'Sea, sand and linen', 'colours' => [['hex' => '#F4EDE1', 'name' => 'Linen'], ['hex' => '#D9B88F', 'name' => 'Sand'], ['hex' => '#C98B5A', 'name' => 'Golden hour'], ['hex' => '#6E8F92', 'name' => 'Low tide'], ['hex' => '#24414A', 'name' => 'Deep water']], 'x' => 60, 'y' => 140, 'w' => 700, 'h' => 260, 'z' => 1],
                    ['kind' => 'note', 'body' => 'Low sun only. Nothing posed: walking, laughing, linen in the wind.', 'tone' => 'gold', 'x' => 800, 'y' => 140, 'w' => 360, 'h' => 260, 'z' => 2],
                    ['kind' => 'link', 'caption' => 'Linen by the sea at golden hour', 'link' => 'https://example.com/mood/coastal-linen', 'x' => 1200, 'y' => 140, 'w' => 340, 'h' => 180, 'z' => 3],
                    ['kind' => 'heading', 'caption' => 'Bare feet, no props', 'x' => 60, 'y' => 460, 'w' => 760, 'h' => 120, 'z' => 4],
                ] as $piece) {
                    $look->items()->create($piece + ['added_by' => $owner->id]);
                }
                // Two more, kept to the team: one of the ready-made examples each.
                foreach (['sea', 'city'] as $example) {
                    $name = collect(MoodExamples::all())->firstWhere('id', $example)['name'];
                    MoodExamples::put($example, MoodBoard::create(['name' => "Example: $name"]), $owner->id);
                }
            }

            if (CallSheetItem::count() === 0) {
                foreach ([
                    ['starts_at' => '2027-01-03 07:30', 'ends_at' => '2027-01-03 08:30', 'title' => 'Hair and make-up', 'location' => 'Villa 2'],
                    ['starts_at' => '2027-01-03 09:00', 'ends_at' => '2027-01-03 10:30', 'title' => 'Look 1: linen shirts', 'location' => 'Beach terrace', 'notes' => 'Light is best before 11:30.'],
                    ['starts_at' => '2027-01-03 13:00', 'ends_at' => '2027-01-03 14:00', 'title' => 'Lunch', 'location' => 'By the pool'],
                    ['starts_at' => '2027-01-03 16:30', 'ends_at' => '2027-01-03 18:00', 'title' => 'Look 2: evening wear', 'location' => 'Pool deck'],
                ] as $item) {
                    CallSheetItem::create($item);
                }
            }
        });
    }
}
