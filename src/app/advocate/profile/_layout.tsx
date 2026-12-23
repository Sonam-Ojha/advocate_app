import { SectionStack } from '@/navigation/SectionStack';

/** The profile is opened from the side menu and belongs to no tab (owner request 2026-12-23): a hidden tab with a back button. */
export default function AdvocateProfileLayout() {
  return <SectionStack standalone />;
}
