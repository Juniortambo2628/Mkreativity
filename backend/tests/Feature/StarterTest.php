<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The starter works end to end: signing up and in, a job, its notes and their history, and roles. */
class StarterTest extends TestCase
{
    use RefreshDatabase;

    private function person(string $email): User
    {
        $user = User::create(['name' => ucfirst(strtok($email, '@')), 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $user->name])->members()->attach($user->id, ['role' => 'owner']);

        return $user;
    }

    public function test_signing_up_asks_for_email_verification_first(): void
    {
        $this->postJson('/api/register', ['name' => 'Ann', 'email' => 'ann@example.com', 'password' => 'secret-password', 'password_confirmation' => 'secret-password'])
            ->assertCreated()->assertJsonPath('data.requires_verification', true);

        $this->postJson('/api/login', ['email' => 'ann@example.com', 'password' => 'secret-password'])
            ->assertOk()->assertJsonPath('data.requires_verification', true);
    }

    public function test_a_verified_person_signs_in(): void
    {
        $this->person('bo@example.com');

        $this->postJson('/api/login', ['email' => 'bo@example.com', 'password' => 'secret-password'])
            ->assertOk()->assertJsonPath('data.user.email', 'bo@example.com')
            ->assertJsonPath('data.token', fn ($token) => ! empty($token));
    }

    public function test_a_job_has_notes_with_history_and_viewers_only_read(): void
    {
        $owner = $this->person('owner@example.com');
        $slug = $this->actingAs($owner, 'sanctum')->postJson('/api/jobs', ['name' => 'First one'])->assertCreated()->json('data.slug');
        $this->getJson('/api/jobs')->assertJsonPath('data.0.role', 'owner');

        $headers = ['X-Workspace' => $slug];
        $note = $this->postJson('/api/notes', ['title' => 'Kick-off'], $headers)->assertCreated()->json('data');
        $this->putJson("/api/notes/{$note['id']}", ['title' => 'Kick-off, Monday'], $headers)->assertOk();
        $this->getJson('/api/revisions', $headers)->assertOk()->assertJsonPath('data.data.0.module', 'notes');

        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn(\App\Models\Job::where('slug', $slug)->first(), 'viewer');
        $this->actingAs($viewer, 'sanctum')->getJson('/api/notes', $headers)->assertOk()->assertJsonCount(1, 'data');
        $this->postJson('/api/notes', ['title' => 'Mine'], $headers)->assertForbidden();

        $stranger = $this->person('stranger@example.com');
        $this->actingAs($stranger, 'sanctum')->getJson('/api/notes', $headers)->assertForbidden();
    }
}
