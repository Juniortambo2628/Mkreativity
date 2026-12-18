import { ArrowLeftRight } from 'lucide-react';
import { AccountMenu as KitAccountMenu } from '@okjt/dashboard';
import { usePermissions } from '@okjt/ui';
import { roleLabel } from '../../dashboard.config';

/** The header's account menu (the kit's): your role here, back to your jobs, log out. */
export default function AccountMenu({ compactLinks }) {
  const { role } = usePermissions();
  return (
    <KitAccountMenu
      compactLinks={compactLinks}
      roleText={roleLabel(role)}
      fallbackName="You"
      extra={({ itemClass }) => (
        <a href="/jobs" role="menuitem" className={`${itemClass} border-b border-tone-100 mb-1`}>
          <ArrowLeftRight className="w-4 h-4 text-accent" />
          Your jobs
        </a>
      )}
    />
  );
}
