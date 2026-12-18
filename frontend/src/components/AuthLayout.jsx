import { AuthLayout as KitAuthLayout } from '@okjt/dashboard';
import { useSite } from '@okjt/site';

/** The sign-in pages' frame (the kit's), with this project's logo. */
export default function AuthLayout(props) {
  const { brand } = useSite();
  return <KitAuthLayout brand={<img src={brand.logo.dark} alt={brand.name} className="h-8 w-auto" />} {...props} />;
}
