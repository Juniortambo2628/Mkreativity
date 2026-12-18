import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthError, AuthField, AuthSubmit, useAuth } from '@okjt/dashboard';
import AuthLayout from '../components/AuthLayout';

/** Creating an account; then the verification email (the server asks for it before the first sign-in). */
export default function SignUp() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', password_confirmation: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [sentTo, setSentTo] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await register(form);
    setSaving(false);
    if (result.requires_verification) return setSentTo(result.email);
    setErrors(Object.fromEntries(Object.entries(result.errors || {}).map(([k, v]) => [k, v[0]])));
    setError(result.message);
  };

  if (sentTo) {
    return (
      <AuthLayout title="Check your inbox" subtitle={<>We sent a link to <strong className="text-body">{sentTo}</strong>. Open it to verify your address, then sign in.</>}
        footer={<Link to="/sign-in" className="hover:text-body">← Back to sign in</Link>} />
    );
  }

  return (
    <AuthLayout title="Join Mkreativity" subtitle="Create your account. It takes a minute."
      footer={<>Already have one? <Link to="/sign-in" className="font-medium text-accent-strong hover:underline">Sign in</Link></>}>
      <AuthError>{error}</AuthError>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <AuthField id="sign-up-name" label="Your name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} required />
        <AuthField id="sign-up-email" label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
        <AuthField id="sign-up-password" label="Password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={set('password')} error={errors.password} required />
        <AuthField id="sign-up-password-confirm" label="Confirm password" type="password" autoComplete="new-password" value={form.password_confirmation} onChange={set('password_confirmation')} required />
        <div className="pt-2"><AuthSubmit loading={saving}>Create account</AuthSubmit></div>
      </form>
    </AuthLayout>
  );
}
