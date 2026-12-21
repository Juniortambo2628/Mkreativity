import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Before the phone checks: sign-in tokens for the demo job's owner and for one
 * person on it (Achieng O., a model, given an account the way signing makes
 * one), and the job's link. All from the invented seed data; nothing real.
 */
const PHP = String.raw`
$job = App\Models\Job::withoutGlobalScopes()->where('slug', 'coastal-linen-demo')->firstOrFail();
$owner = App\Models\User::where('email', config('admin.email'))->firstOrFail();
$person = App\Models\JobPerson::withoutGlobalScopes()->where('job_id', $job->id)->where('email', 'achieng@example.com')->firstOrFail();
$user = App\Models\User::firstOrCreate(['email' => 'achieng@example.com'], ['name' => 'Achieng O.', 'password' => bcrypt(Illuminate\Support\Str::random(32)), 'email_verified_at' => now()]);
if ($person->user_id !== $user->id) { $person->forceFill(['user_id' => $user->id])->save(); }
echo json_encode(['owner' => $owner->createToken('e2e')->plainTextToken, 'signer' => $user->createToken('e2e')->plainTextToken, 'slug' => $job->slug, 'link' => $job->linkToken()]);
`;

export default function setup() {
  const out = execFileSync('php', ['artisan', 'tinker', '--execute', PHP], { cwd: resolve(import.meta.dirname, '../../backend'), encoding: 'utf8' });
  const json = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
  writeFileSync(resolve(import.meta.dirname, '.auth.json'), json);
}
