import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@okjt/dashboard';
import { SiteProvider } from '@okjt/site';
import api from './services/api';
import { site } from './site.config';
import RequireAuth from './components/RequireAuth';
import Home from './pages/Home';

const Verify = lazy(() => import('./pages/Verify'));
const DemoSign = lazy(() => import('./pages/DemoSign'));
const NotReady = lazy(() => import('./pages/NotReady'));
const Landing = lazy(() => import('./pages/Landing'));
const JobLink = lazy(() => import('./pages/JobLink'));
const JobSign = lazy(() => import('./pages/JobSign'));

const SignIn = lazy(() => import('./pages/SignIn'));
const SignUp = lazy(() => import('./pages/SignUp'));
const AuthPages = lazy(() => import('./pages/AuthPages'));
const Work = lazy(() => import('./pages/Work'));
const WorkJob = lazy(() => import('./pages/WorkJob'));
const ShootDay = lazy(() => import('./pages/ShootDay'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const Overview = lazy(() => import('./pages/dashboard/Overview'));
const Notes = lazy(() => import('./pages/dashboard/Notes'));
const Brief = lazy(() => import('./pages/dashboard/Brief'));
const People = lazy(() => import('./pages/dashboard/People'));
const CallSheet = lazy(() => import('./pages/dashboard/CallSheet'));
const Signing = lazy(() => import('./pages/dashboard/Signing'));
const Extras = lazy(() => import('./pages/dashboard/Extras'));
const Shortlists = lazy(() => import('./pages/dashboard/Shortlists'));
const MoodBoard = lazy(() => import('./pages/dashboard/MoodBoard'));
const Payments = lazy(() => import('./pages/dashboard/Payments'));
const Privacy = lazy(() => import('./pages/Privacy'));
const PrivacyRequests = lazy(() => import('./pages/PrivacyRequests'));
const AdminOverview = lazy(() => import('./pages/AdminOverview'));
const AdminPlans = lazy(() => import('./pages/AdminPlans'));
const NotFound = lazy(() => import('./pages/NotFound'));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

/**
 * Mkreativity: the public pages (/, the landing pages, /verify, the /demo/sign example), signing in and up, your work
 * (/jobs: every job, one job, its shoot day) and the dashboard of the job you open (/dashboard).
 */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider api={api}>
          <SiteProvider site={site}>
            {/* On a phone, messages leave the corner free: a dialog's close button is there (index.css). */}
            <Toaster position="top-right" containerStyle={{ right: 'var(--toast-right)' }} />
            <Suspense fallback={null}>
              <Routes>
                <Route path="/" element={<Home />} />
                {['/how-it-works', '/models', '/creators', '/organisers'].map((p) => <Route key={p} path={p} element={<Landing path={p} />} />)}
                <Route path="/verify" element={<Verify />} />
                <Route path="/verify/:number" element={<Verify />} />
                <Route path="/demo/sign" element={<DemoSign />} />
                <Route path="/j/:token" element={<JobLink />} />
                <Route path="/j/:token/sign" element={<JobSign />} />
                <Route path="/advocates" element={<NotReady eyebrow="For advocates" />} />
                <Route path="/check" element={<NotReady eyebrow="Check a brand contract" image="creator" />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/privacy/requests" element={<RequireAuth><PrivacyRequests /></RequireAuth>} />
                <Route path="/admin" element={<RequireAuth><AdminOverview /></RequireAuth>} />
                <Route path="/admin/plans" element={<RequireAuth><AdminPlans /></RequireAuth>} />
                <Route path="/sign-in" element={<SignIn />} />
                <Route path="/sign-up" element={<SignUp />} />
                <Route path="/verify-email/:id/:hash" element={<AuthPages page="verify" />} />
                <Route path="/accept-invite" element={<AuthPages page="invite" />} />
                <Route path="/jobs" element={<RequireAuth><Work /></RequireAuth>} />
                <Route path="/jobs/:slug" element={<RequireAuth><WorkJob /></RequireAuth>} />
                <Route path="/jobs/:slug/day" element={<RequireAuth><ShootDay /></RequireAuth>} />
                <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>}>
                  <Route index element={<Overview />} />
                  <Route path="brief" element={<Brief />} />
                  <Route path="people" element={<People />} />
                  <Route path="call-sheet" element={<CallSheet />} />
                  <Route path="signing" element={<Signing />} />
                  <Route path="shortlists" element={<Shortlists />} />
                  <Route path="mood" element={<MoodBoard />} />
                  <Route path="extras" element={<Extras />} />
                  <Route path="payments" element={<Payments />} />
                  <Route path="notes" element={<Notes />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </SiteProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
