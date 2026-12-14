import { Stack, useLocalSearchParams } from "expo-router";
import {
  Check,
  CheckCheck,
  FileUp,
  ShieldCheck,
  Trash2,
  Undo2,
  X,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";

import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Badge, Button, Notice, TextField } from "@/components/ui";
import { fieldErrors, formError } from "@/features/auth/formErrors";
import { formatDateTime } from "@/features/dashboard/format";
import { FileTile, OpenFileButton } from "@/features/documents/components";
import { pickDocument } from "@/features/documents/files";
import { formatBytes } from "@/features/documents/format";
import {
  ConfirmAction,
  DetailRows,
  LinkRow,
  Section,
  practiceStyles as s,
} from "@/features/practice/components";
import { practiceRoutes } from "@/features/practice/routes";

import {
  AdvocateSummary,
  NetworkState,
  ReferralStatusBadge,
  networkReady,
} from "../components";
import { useReferral, useReferralActions } from "../queries";
import { networkRoutes } from "../routes";
import type { ReferralDetail } from "../types";

const NOTE_MAX = 500;
/** Documents per referral (NETWORK_REFERRAL_MAX_FILES; the server checks again). */
const MAX_FILES = 10;

/** One referral: what was sent, the client's consent, the documents, the actions the server allows, and its history. */
export function ReferralDetailScreen() {
  const { t } = useTranslation();
  const { uuid = "" } = useLocalSearchParams<{ uuid: string }>();
  const query = useReferral(uuid);
  const referral = query.data;

  return (
    <Screen
      testID="referral-screen"
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <Stack.Screen
        options={{ title: referral?.reference ?? t("referrals.detailTitle") }}
      />
      <NetworkState query={query} />
      {referral && networkReady(query) ? (
        <ReferralView referral={referral} />
      ) : null}
    </Screen>
  );
}

function ReferralView({ referral }: { referral: ReferralDetail }) {
  const { t, i18n } = useTranslation();
  const sent = referral.direction === "sent";
  const other = sent ? referral.to : referral.from;

  return (
    <>
      <Section title={referral.title} testID="referral-summary">
        <View style={s.wrapRow}>
          <ReferralStatusBadge
            status={referral.status}
            testID="referral-status"
          />
          <Badge
            label={t(
              sent
                ? "referrals.direction.sent"
                : "referrals.direction.received",
            )}
          />
          <Text variant="small">{referral.reference}</Text>
        </View>
        <DetailRows
          items={[
            {
              label: t("referrals.fields.caseType"),
              value: t(`practice.category.${referral.case_type}`, {
                defaultValue: referral.case_type,
              }),
            },
            {
              label: t("referrals.fields.caseReference"),
              value: referral.case_reference,
            },
            { label: t("referrals.fields.court"), value: referral.court },
            {
              label: t("referrals.fields.sentAt"),
              value: formatDateTime(referral.created_at, i18n.language),
            },
            {
              label: t("referrals.fields.respondedAt"),
              value: referral.responded_at
                ? formatDateTime(referral.responded_at, i18n.language)
                : null,
            },
            {
              label: t("referrals.fields.closedAt"),
              value: referral.closed_at
                ? formatDateTime(referral.closed_at, i18n.language)
                : null,
            },
          ]}
        />
        <Text>{referral.description}</Text>
        {referral.response_note ? (
          <Notice
            title={t("referrals.responseNote")}
            message={referral.response_note}
            testID="response-note"
          />
        ) : null}
      </Section>

      <Section
        title={t(sent ? "referrals.referredTo" : "referrals.referredBy")}
        testID="referral-party"
      >
        <LinkRow
          href={networkRoutes.advocate(other.uuid)}
          first
          label={other.name}
          testID="referral-advocate"
        >
          <AdvocateSummary advocate={other} />
        </LinkRow>
      </Section>

      <Section title={t("referrals.consent.title")} testID="referral-consent">
        <View style={s.wrapRow}>
          {referral.consent.confirmed ? (
            <Badge
              tone="success"
              icon={ShieldCheck}
              label={t("referrals.consent.confirmed")}
              testID="consent-confirmed"
            />
          ) : (
            <Badge tone="warning" label={t("referrals.consent.notRecorded")} />
          )}
        </View>
        <Text variant="small">
          {referral.consent.confirmed_at
            ? t(
                sent
                  ? "referrals.consent.byYouAt"
                  : "referrals.consent.bySenderAt",
                {
                  date: formatDateTime(
                    referral.consent.confirmed_at,
                    i18n.language,
                  ),
                },
              )
            : t("referrals.consent.noDate")}
        </Text>
        {referral.consent.note ? (
          <Text variant="small">{referral.consent.note}</Text>
        ) : null}
      </Section>

      {referral.linked_case ? (
        <Section
          title={t("referrals.linkedCase")}
          description={t("referrals.linkedCaseHint")}
          testID="referral-linked-case"
        >
          <LinkRow
            href={practiceRoutes.case(referral.linked_case.uuid)}
            first
            label={referral.linked_case.title}
            testID="open-linked-case"
          >
            <Text weight="medium">{referral.linked_case.title}</Text>
          </LinkRow>
        </Section>
      ) : null}

      <ReferralActions referral={referral} />
      <ReferralFiles referral={referral} />

      <Section
        title={t("referrals.history.title")}
        description={t("referrals.history.description")}
        testID="referral-events"
      >
        {referral.events.length === 0 ? (
          <Text variant="small">{t("referrals.history.empty")}</Text>
        ) : null}
        {referral.events.map((event, index) => (
          <View key={`${event.type}-${event.at ?? ""}-${index}`} style={s.gap}>
            <Text weight="medium">
              {t(`referrals.event.${event.type}`, { defaultValue: event.type })}
            </Text>
            <Text variant="caption">
              {[
                event.by_me ? t("referrals.history.you") : event.actor,
                formatDateTime(event.at, i18n.language),
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
        ))}
      </Section>
    </>
  );
}

/** Accept / decline (recipient), withdraw (sender) and complete: only what `can` allows. */
function ReferralActions({ referral }: { referral: ReferralDetail }) {
  const { t } = useTranslation();
  const { accept, reject, withdraw, complete } = useReferralActions(
    referral.uuid,
  );
  const [note, setNote] = useState("");
  const { can } = referral;
  const error =
    accept.error ?? reject.error ?? withdraw.error ?? complete.error;
  const failure = formError(
    error,
    t("practice.saveError"),
    t("auth.networkError"),
  );
  const errors = fieldErrors(accept.error ?? reject.error);
  const busy =
    accept.isPending ||
    reject.isPending ||
    withdraw.isPending ||
    complete.isPending;

  if (!can.respond && !can.withdraw && !can.complete) return null;

  return (
    <Section title={t("referrals.actions.title")} testID="referral-actions">
      {failure ? (
        <Notice tone="danger" message={failure} testID="referral-error" />
      ) : null}
      {can.respond ? (
        <>
          <Text variant="small">{t("referrals.actions.respondHint")}</Text>
          <TextField
            label={t("referrals.actions.note")}
            hint={t("referrals.actions.noteHint")}
            value={note}
            onChangeText={setNote}
            error={errors.note}
            multiline
            style={s.multiline}
            maxLength={NOTE_MAX}
            testID="response-note-input"
          />
          <View style={s.wrapRow}>
            <Button
              title={t("referrals.actions.accept")}
              icon={Check}
              loading={accept.isPending}
              disabled={busy}
              onPress={() => accept.mutate(note.trim() || null)}
              testID="accept-referral"
            />
            <ConfirmAction
              label={t("referrals.actions.decline")}
              question={t("referrals.actions.declineQuestion")}
              confirmLabel={t("referrals.actions.decline")}
              variant="danger"
              icon={X}
              pending={reject.isPending}
              onConfirm={() => reject.mutate(note.trim() || null)}
            />
          </View>
        </>
      ) : null}
      {can.complete ? (
        <ConfirmAction
          label={t("referrals.actions.complete")}
          question={t("referrals.actions.completeQuestion")}
          confirmLabel={t("referrals.actions.complete")}
          icon={CheckCheck}
          pending={complete.isPending}
          onConfirm={() => complete.mutate()}
        />
      ) : null}
      {can.withdraw ? (
        <ConfirmAction
          label={t("referrals.actions.withdraw")}
          question={t("referrals.actions.withdrawQuestion")}
          confirmLabel={t("referrals.actions.withdraw")}
          variant="danger"
          icon={Undo2}
          pending={withdraw.isPending}
          onConfirm={() => withdraw.mutate()}
        />
      ) : null}
    </Section>
  );
}

/**
 * The documents sent with the referral. The recipient gets only their number until they accept
 * (`files` is null); files are opened through the API, never by a link.
 */
function ReferralFiles({ referral }: { referral: ReferralDetail }) {
  const { t, i18n } = useTranslation();
  const { addFile, removeFile } = useReferralActions(referral.uuid);
  const { files, can } = referral;
  const errors = fieldErrors(addFile.error);
  const failure =
    errors.file ??
    formError(
      addFile.error ?? removeFile.error,
      t("practice.saveError"),
      t("auth.networkError"),
    );

  const add = async () => {
    const picked = await pickDocument();
    if (picked) addFile.mutate(picked);
  };

  return (
    <Section title={t("referrals.files.title")} testID="referral-files">
      {failure ? (
        <Notice tone="danger" message={failure} testID="referral-file-error" />
      ) : null}
      {files === null ? (
        <Notice
          message={
            referral.files_count === 0
              ? t("referrals.files.empty")
              : t("referrals.files.afterAccept", {
                  count: referral.files_count,
                })
          }
          testID="files-locked"
        />
      ) : (
        <>
          {files.length === 0 ? (
            <Text variant="small">{t("referrals.files.empty")}</Text>
          ) : null}
          {files.map((file) => (
            <View
              key={file.uuid}
              style={s.gap}
              testID={`referral-file-${file.uuid}`}
            >
              <View style={s.wrapRow}>
                <FileTile extension={file.extension} />
                <View style={s.flex}>
                  <Text weight="medium" numberOfLines={2}>
                    {file.title}
                  </Text>
                  <Text variant="caption">
                    {[
                      formatBytes(file.size_bytes, i18n.language),
                      t(
                        file.from_case
                          ? "referrals.files.fromCase"
                          : "referrals.files.uploaded",
                      ),
                    ].join(" · ")}
                  </Text>
                </View>
              </View>
              <View style={s.wrapRow}>
                {can.open_files ? (
                  <OpenFileButton
                    path={`/referrals/${referral.uuid}/files/${file.uuid}`}
                    fileName={`${file.title}.${file.extension}`}
                    variant="secondary"
                    testID={`open-referral-file-${file.uuid}`}
                  />
                ) : null}
                {can.manage_files ? (
                  <ConfirmAction
                    label={t("referrals.files.remove")}
                    question={t("referrals.files.removeQuestion", {
                      name: file.title,
                    })}
                    confirmLabel={t("referrals.files.remove")}
                    variant="danger"
                    icon={Trash2}
                    pending={
                      removeFile.isPending && removeFile.variables === file.uuid
                    }
                    onConfirm={() => removeFile.mutate(file.uuid)}
                  />
                ) : null}
              </View>
            </View>
          ))}
        </>
      )}
      {can.manage_files ? (
        <>
          <Text variant="small">{t("referrals.files.manageHint")}</Text>
          <Button
            title={t("referrals.files.add")}
            variant="secondary"
            size="sm"
            icon={FileUp}
            loading={addFile.isPending}
            disabled={addFile.isPending || (files?.length ?? 0) >= MAX_FILES}
            onPress={() => void add()}
            testID="add-referral-file"
          />
        </>
      ) : null}
    </Section>
  );
}
