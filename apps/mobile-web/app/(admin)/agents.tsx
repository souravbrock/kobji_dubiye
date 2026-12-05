import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AGENT_APPROVAL_FILTERS, AGENT_EMPLOYMENT_TYPES } from '@kobji/shared';
import {
  AppModal,
  Button,
  Card,
  Dropdown,
  EmptyState,
  Input,
  LoadingState,
  StatusBadge,
  Tabs,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import {
  adminDecideAgent,
  adminGetAgentSignedDocuments,
  adminListAgents,
  adminSendAgentExpiryReminder,
} from '../../src/lib/agent-admin-api';
import { colors } from '../../src/theme/tokens';

export default function AdminAgentsScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<(typeof AGENT_APPROVAL_FILTERS)[number]>('PENDING');
  const [agents, setAgents] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const [docsModalAgent, setDocsModalAgent] = useState<string | null>(null);
  const [signedDocs, setSignedDocs] = useState<Array<Record<string, unknown>>>([]);

  const [reasonModal, setReasonModal] = useState<{
    agentId: string;
    decision: 'REJECT' | 'SUSPEND';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [employmentType, setEmploymentType] = useState<'STAFF' | 'THIRD_PARTY'>('THIRD_PARTY');
  const [partnerName, setPartnerName] = useState('');

  const loadAgents = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await adminListAgents(accessToken, filter);
      setAgents(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load agents', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAgents();
  }, [accessToken, filter]);

  const handleDecision = async (
    agentId: string,
    decision: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'RESUME',
    reason?: string,
  ) => {
    if (!accessToken) return;
    try {
      await adminDecideAgent(accessToken, agentId, {
        decision,
        reason,
        employmentType,
        partnerCompanyName: partnerName.trim() || undefined,
      });
      showToast(`Agent ${decision.toLowerCase()}d`, 'success');
      setReasonModal(null);
      setReasonText('');
      await loadAgents();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const openDocs = async (agentId: string) => {
    if (!accessToken) return;
    try {
      const docs = await adminGetAgentSignedDocuments(accessToken, agentId);
      setSignedDocs(docs);
      setDocsModalAgent(agentId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load signed docs', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <Tabs
        items={AGENT_APPROVAL_FILTERS.map((f) => ({ key: f, label: f }))}
        activeKey={filter}
        onChange={setFilter}
      />

      <Card title="Approval Defaults (Staff vs Third-party)">
        <Dropdown
          label="Employment Type"
          options={AGENT_EMPLOYMENT_TYPES.map((e) => ({ label: e, value: e }))}
          value={employmentType}
          onChange={(v) => setEmploymentType(v as 'STAFF' | 'THIRD_PARTY')}
        />
        {employmentType === 'THIRD_PARTY' ? (
          <Input
            label="Partner Company Name (optional)"
            value={partnerName}
            onChangeText={setPartnerName}
          />
        ) : null}
      </Card>

      {loading ? (
        <LoadingState message="Loading delivery agents..." />
      ) : agents.length === 0 ? (
        <EmptyState title={`No ${filter} agents`} />
      ) : (
        agents.map((a) => {
          const id = String(a.id);
          const status = String(a.approvalStatus);
          return (
            <Card
              key={id}
              title={String(a.govtIdName)}
              subtitle={`${String(a.phone)} • ${String(a.email)}`}
            >
              <StatusBadge status={status} />
              <Text style={styles.meta}>
                Licence: {String(a.drivingLicenceNumber)} • Type: {String(a.employmentType)}
              </Text>
              {a.licenceExpiringSoon || a.insuranceExpiringSoon ? (
                <Text style={styles.warning}>Document expiring within 30 days!</Text>
              ) : null}
              <View style={styles.actions}>
                <Button
                  title="View Private Docs"
                  variant="outline"
                  onPress={() => void openDocs(id)}
                />
                <Button
                  title="Send Expiry Reminder"
                  variant="ghost"
                  onPress={async () => {
                    if (!accessToken) return;
                    await adminSendAgentExpiryReminder(accessToken, id);
                    showToast('Expiry reminder emailed', 'info');
                  }}
                />
                {status !== 'APPROVED' ? (
                  <Button
                    title={status === 'SUSPENDED' ? 'Resume' : 'Approve'}
                    onPress={() =>
                      void handleDecision(id, status === 'SUSPENDED' ? 'RESUME' : 'APPROVE')
                    }
                  />
                ) : null}
                {status === 'APPROVED' ? (
                  <Button
                    title="Suspend"
                    variant="secondary"
                    onPress={() => setReasonModal({ agentId: id, decision: 'SUSPEND' })}
                  />
                ) : null}
                {status !== 'REJECTED' ? (
                  <Button
                    title="Reject"
                    variant="danger"
                    onPress={() => setReasonModal({ agentId: id, decision: 'REJECT' })}
                  />
                ) : null}
              </View>
            </Card>
          );
        })
      )}

      <AppModal
        visible={Boolean(docsModalAgent)}
        title="Private Signed Documents (5-min expiry)"
        onClose={() => setDocsModalAgent(null)}
      >
        {signedDocs.map((d) => (
          <View key={String(d.id)} style={styles.docRow}>
            <Text style={styles.docTitle}>{String(d.docType)}</Text>
            <Text style={styles.docUrl} selectable>
              {String(d.signedUrl)}
            </Text>
          </View>
        ))}
      </AppModal>

      <AppModal
        visible={Boolean(reasonModal)}
        title={reasonModal?.decision === 'SUSPEND' ? 'Suspend Agent' : 'Reject Agent'}
        onClose={() => setReasonModal(null)}
      >
        <Input label="Reason" value={reasonText} onChangeText={setReasonText} />
        <Button
          title="Confirm"
          variant="danger"
          disabled={!reasonText.trim()}
          onPress={() => {
            if (reasonModal) {
              void handleDecision(reasonModal.agentId, reasonModal.decision, reasonText.trim());
            }
          }}
        />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  meta: { fontSize: 13, color: colors.textSecondary },
  warning: { fontSize: 13, fontWeight: '700', color: colors.warning },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  docRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 4 },
  docTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  docUrl: { fontSize: 11, color: colors.info },
});
