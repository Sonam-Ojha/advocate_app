/**
 * Top of the advocate dashboard (design option A, 2026-12-22): a dark card with the greeting, the date and practice,
 * the verification status and the next scheduled hearing. The hearing comes from the hearings widget, so nothing is
 * shown when that module is not available, and an honest line when nothing is scheduled.
 *
 * The client dashboard has the same card (2026-12-23): the greeting, their advocate with call / message / email, and
 * the next hearing once the advocate has added a case.
 */
import { Link } from 'expo-router';
import { ChevronRight, Mail, MessageCircle, Phone, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Avatar } from '@/components/ui';
import { chatRoutes } from '@/features/chat/routes';
import { hearingRoutes } from '@/features/hearings/routes';
import { relativeDay } from '@/features/practice/format';
import { practiceRoutes } from '@/features/practice/routes';
import { formatTime } from '@/lib/dates';
import { getActiveScheme } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { intlLocale } from './format';
import type { AdvocateDashboardData, ClientDashboardData, HearingsWidgetData, MyAdvocatesWidgetData, NextHearingWidgetData } from './types';

/** Fixed light text on the hero, whose background is dark in both themes. */
const ON_HERO = tokens.palette.surface;

export function DashboardHero({ data, subtitle }: { data: AdvocateDashboardData; subtitle: string }) {
  const { t } = useTranslation();
  const hearings = data.widgets.hearings.status === 'ready' ? data.widgets.hearings.data : null;

  return (
    <View style={styles.hero} testID="dashboard-hero">
      <View style={styles.ring} pointerEvents="none" />
      <View style={styles.greeting}>
        <Text variant="title" accessibilityRole="header" style={styles.name}>
          {t('dashboard.welcome', { name: data.user.name })}
        </Text>
        {subtitle ? (
          <Text variant="small" style={styles.soft}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {hearings ? <NextHearing data={hearings} /> : null}
    </View>
  );
}

export function ClientDashboardHero({ data, subtitle }: { data: ClientDashboardData; subtitle: string }) {
  const { t } = useTranslation();
  const w = data.widgets;
  const advocates = w.advocate.status === 'ready' ? w.advocate.data.items : [];
  const hasCases = w.cases.status === 'ready' && w.cases.data.total > 0;
  const next = w.next_hearing.status === 'ready' ? w.next_hearing.data : null;

  return (
    <View style={styles.hero} testID="dashboard-hero">
      <View style={styles.ring} pointerEvents="none" />
      <View style={styles.greeting}>
        <Text variant="title" accessibilityRole="header" style={styles.name}>
          {t('dashboard.welcome', { name: data.user.name })}
        </Text>
        <Text variant="small" style={styles.soft}>
          {subtitle}
        </Text>
      </View>
      {advocates.map((advocate, index) => (
        <AdvocatePanel key={index} advocate={advocate} />
      ))}
      {/* Until the advocate adds a case there is no hearing to speak of. */}
      {next && hasCases ? <ClientHearingPanel data={next} /> : null}
    </View>
  );
}

function AdvocatePanel({ advocate }: { advocate: MyAdvocatesWidgetData['items'][number] }) {
  const { t } = useTranslation();
  return (
    <View style={styles.panel} testID="hero-advocate">
      <View style={styles.panelFill} pointerEvents="none" />
      <Avatar name={advocate.name} size={44} />
      <View style={styles.panelText}>
        <Text variant="caption" style={styles.overline}>
          {t('dashboard.widgets.advocate.yours')}
        </Text>
        <Text weight="semibold" style={styles.onHero} numberOfLines={1}>
          {advocate.name}
        </Text>
        {/* A one-person practice is named after the advocate: no need to say it twice. */}
        {advocate.practice && advocate.practice !== advocate.name ? (
          <Text variant="caption" style={styles.soft} numberOfLines={1}>
            {advocate.practice}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        {advocate.phone ? (
          <HeroAction
            icon={Phone}
            label={t('dashboard.widgets.advocate.callLabel', { phone: advocate.phone })}
            onPress={() => void Linking.openURL(`tel:${advocate.phone}`).catch(() => undefined)}
          />
        ) : null}
        <Link href={chatRoutes('client').newChat} asChild>
          <HeroAction icon={MessageCircle} label={t('dashboard.widgets.advocate.messageLabel', { name: advocate.name })} />
        </Link>
        {advocate.email ? (
          <HeroAction
            icon={Mail}
            label={t('dashboard.widgets.advocate.emailLabel', { email: advocate.email })}
            onPress={() => void Linking.openURL(`mailto:${advocate.email}`).catch(() => undefined)}
          />
        ) : null}
      </View>
    </View>
  );
}

/** A round white button on the hero (also a `Link asChild` child: it builds its own style, the web drops style functions). */
function HeroAction({ icon: Icon, label, style: _linkStyle, ...props }: PressableProps & { icon: LucideIcon; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} {...props} style={styles.action}>
      {({ pressed }) => (
        <View style={pressed ? styles.actionPressed : undefined}>
          <Icon size={18} color={tokens.palette.primary} />
        </View>
      )}
    </Pressable>
  );
}

function ClientHearingPanel({ data }: { data: NextHearingWidgetData }) {
  const { t, i18n } = useTranslation();
  const title = t('dashboard.widgets.next_hearing.title');
  const next = data.case;

  if (!next) {
    return (
      <View style={styles.panel}>
        <View style={styles.panelFill} pointerEvents="none" />
        <View style={styles.panelText}>
          <Text variant="caption" style={styles.overline}>
            {title}
          </Text>
          <Text variant="small" style={styles.soft}>
            {t('dashboard.widgets.next_hearing.empty')}
          </Text>
        </View>
      </View>
    );
  }

  const [, month, day] = dateParts(next.date, i18n.language);
  const when = [formatTime(next.time, i18n.language), relativeDay(next.date, t)].filter(Boolean).join(' · ');
  const where = [next.court_name, next.courtroom].filter(Boolean).join(', ');
  return (
    <Link href={practiceRoutes.myCase(next.uuid)} asChild>
      <Panel accessibilityRole="link" accessibilityLabel={`${title}: ${next.title}, ${when}`} testID="hero-next-hearing">
        <View style={styles.date}>
          <Text style={styles.dateMonth} weight="semibold">
            {month}
          </Text>
          <Text style={styles.dateDay} weight="bold">
            {day}
          </Text>
        </View>
        <View style={styles.panelText}>
          <Text variant="caption" style={styles.overline}>
            {title}
          </Text>
          <Text weight="semibold" style={styles.onHero} numberOfLines={1}>
            {next.title}
          </Text>
          <Text variant="caption" style={styles.soft} numberOfLines={2}>
            {[when, where, next.purpose ? t('dashboard.widgets.next_hearing.purpose', { purpose: next.purpose }) : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <ChevronRight size={18} color={ON_HERO} />
      </Panel>
    </Link>
  );
}

function NextHearing({ data }: { data: HearingsWidgetData }) {
  const { t, i18n } = useTranslation();
  const next = data.items[0];
  const title = t('dashboard.widgets.next_hearing.title');

  if (!next) {
    return (
      <View style={styles.panel}>
        <View style={styles.panelFill} pointerEvents="none" />
        <View style={styles.panelText}>
          <Text variant="caption" style={styles.overline}>
            {title}
          </Text>
          <Text variant="small" style={styles.soft}>
            {t('dashboard.widgets.hearings.empty')}
          </Text>
        </View>
      </View>
    );
  }

  const [, month, day] = dateParts(next.date, i18n.language);
  const when = [formatTime(next.time, i18n.language), relativeDay(next.date, t)].filter(Boolean).join(' · ');
  const where = [next.court_name, next.courtroom].filter(Boolean).join(', ');
  return (
    <Link href={next.hearing_uuid ? hearingRoutes.hearing(next.hearing_uuid) : practiceRoutes.case(next.uuid)} asChild>
      <Panel accessibilityRole="link" accessibilityLabel={`${title}: ${next.title}, ${when}`} testID="hero-next-hearing">
        <View style={styles.date}>
          <Text style={styles.dateMonth} weight="semibold">
            {month}
          </Text>
          <Text style={styles.dateDay} weight="bold">
            {day}
          </Text>
        </View>
        <View style={styles.panelText}>
          <Text variant="caption" style={styles.overline}>
            {title}
          </Text>
          <Text weight="semibold" style={styles.onHero} numberOfLines={1}>
            {next.title}
          </Text>
          <Text variant="caption" style={styles.soft} numberOfLines={2}>
            {[when, where].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <ChevronRight size={18} color={ON_HERO} />
      </Panel>
    </Link>
  );
}

/** Year, short month ("DEC") and day ("23") of a calendar date, in the UI language. */
function dateParts(value: string, language: string | undefined): [string, string, string] {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  const month = new Intl.DateTimeFormat(intlLocale(language), { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
  return [String(y), month.toUpperCase(), String(d)];
}

/** Pressable child for `Link asChild` that builds its own style (the web drops style functions). */
function Panel({ style: _linkStyle, children, ...props }: PressableProps & { children: ReactNode }) {
  return (
    <Pressable {...props} style={styles.panel}>
      {({ pressed }) => (
        <>
          <View style={[styles.panelFill, pressed && styles.panelFillPressed]} pointerEvents="none" />
          {children}
        </>
      )}
    </Pressable>
  );
}

const styles = themedStyles(() => {
  const c = tokens.color;
  const dark = getActiveScheme() === 'dark';
  return StyleSheet.create({
    hero: {
      gap: tokens.space.sm + 4,
      padding: tokens.space.md + 4,
      borderRadius: 24,
      overflow: 'hidden',
      // The sidebar indigo in light; in the black dark theme a lifted violet surface so the card still stands out.
      backgroundColor: dark ? c.primarySoft : c.sidebar,
      borderWidth: dark ? StyleSheet.hairlineWidth : 0,
      borderColor: c.borderStrong,
      boxShadow: tokens.shadow.raised,
    },
    ring: {
      position: 'absolute',
      top: -48,
      right: -48,
      width: 170,
      height: 170,
      borderRadius: 85,
      borderWidth: 28,
      borderColor: tokens.palette.surface,
      opacity: 0.06,
    },
    greeting: { gap: tokens.space.xxs },
    name: { color: ON_HERO },
    onHero: { color: ON_HERO },
    soft: { color: c.sidebarForeground },
    panel: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm + 4,
      marginTop: tokens.space.xs,
      padding: tokens.space.sm + 6,
      borderRadius: 16,
      overflow: 'hidden',
    },
    // A see-through white layer under the panel's content (opacity, not an rgba colour: colours come from tokens only).
    panelFill: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: tokens.palette.surface,
      backgroundColor: tokens.palette.surface,
      opacity: 0.1,
    },
    panelFillPressed: { opacity: 0.18 },
    panelText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    overline: { color: c.sidebarForeground, textTransform: 'uppercase', letterSpacing: 0.6 },
    date: {
      width: 48,
      height: 52,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.palette.surface,
    },
    actions: { flexDirection: 'row', gap: tokens.space.xs + 2 },
    action: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.palette.surface,
    },
    actionPressed: { opacity: 0.6 },
    dateMonth: { fontSize: 10, lineHeight: 12, color: tokens.palette.primary },
    dateDay: { fontSize: 19, lineHeight: 23, color: tokens.palette.primary },
  });
});
