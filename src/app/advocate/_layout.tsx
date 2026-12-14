import { RoleTabs } from '@/navigation/RoleTabs';
import { advocateNavigation } from '@/navigation/roleNavigation';

export default function AdvocateLayout() {
  return <RoleTabs navigation={advocateNavigation} />;
}
