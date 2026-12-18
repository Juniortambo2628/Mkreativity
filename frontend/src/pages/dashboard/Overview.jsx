import { Link, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { NotebookPen } from 'lucide-react';
import { AdminCard, AdminPageHero, AdminPageLayout, AdminSummaryCards } from '@okjt/dashboard';
import api from '../../services/api';

/** The job's front page: a few numbers and where to go next. */
export default function Overview() {
  const { workspace } = useOutletContext();
  const { data: notes = [] } = useQuery({ queryKey: ['notes'], queryFn: () => api.get('/notes').then((res) => res.data) });

  return (
    <AdminPageLayout
      hero={<AdminPageHero title={workspace.name} breadcrumb="Overview" description="Everything in this job, at a glance." />}
      summary={<AdminSummaryCards cards={[{ label: 'Notes', value: notes.length, icon: NotebookPen }]} />}
    >
      <AdminCard>
        <p className="text-sm text-soft">
          Start with <Link to="/dashboard/notes" className="font-medium text-accent-strong hover:underline">Notes</Link>: every change is kept in the version history, and the people you invite (Share, in the header) see who else is here.
        </p>
      </AdminCard>
    </AdminPageLayout>
  );
}
