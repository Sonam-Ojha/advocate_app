import { RoleTabs } from '@/navigation/RoleTabs';
import { clientNavigation } from '@/navigation/roleNavigation';

export default function ClientLayout() {
  return <RoleTabs navigation={clientNavigation} />;
}
