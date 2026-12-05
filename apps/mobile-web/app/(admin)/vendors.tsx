import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { VENDOR_APPROVAL_FILTERS } from '@kobji/shared';
import {
  AppModal,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  StatusBadge,
  Tabs,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import {
  adminDecideChangeRequest,
  adminDecideVendor,
  adminListChangeRequests,
  adminListVendors,
} from '../../src/lib/vendor-admin-api';
import { colors } from '../../src/theme/tokens';

export default function AdminVendorsScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<(typeof VENDOR_APPROVAL_FILTERS)[number]>('PENDING');
  const [vendors, setVendors] = useState<Array<Record<string, unknown>>>([]);
  const [changeRequests, setChangeRequests] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const [rejectVendorId, setRejectVendorId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadAll = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [vRes, crRes] = await Promise.all([
        adminListVendors(accessToken, filter),
        adminListChangeRequests(accessToken),
      ]);
      setVendors(vRes.items);
      setChangeRequests(crRes.filter((c) => c.status === 'PENDING'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load vendors', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [accessToken, filter]);

  const handleDecision = async (
    vendorId: string,
    decision: 'APPROVE' | 'REJECT' | 'PAUSE' | 'RESUME',
    reason?: string,
  ) => {
    if (!accessToken) return;
    try {
      await adminDecideVendor(accessToken, vendorId, { decision, reason });
      showToast(`Vendor ${decision.toLowerCase()}d`, 'success');
      setRejectVendorId(null);
      setRejectReason('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const handleChangeDecision = async (id: string, decision: 'APPROVE' | 'REJECT') => {
    if (!accessToken) return;
    try {
      await adminDecideChangeRequest(accessToken, id, { decision });
      showToast(`Change request ${decision.toLowerCase()}d`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <Tabs
        items={VENDOR_APPROVAL_FILTERS.map((f) => ({ key: f, label: f }))}
        activeKey={filter}
        onChange={setFilter}
      />

      {loading ? (
        <LoadingState message="Loading vendors..." />
      ) : vendors.length === 0 ? (
        <EmptyState
          title={`No ${filter} vendors`}
          description="Vendors matching this status will appear here."
        />
      ) : (
        vendors.map((v) => {
          const id = String(v.id);
          const status = String(v.approvalStatus);
          const docs = (v.documents as Array<Record<string, unknown>> | undefined) ?? [];
          return (
            <Card
              key={id}
              title={String(v.businessName)}
              subtitle={`FSSAI: ${String(v.fssaiNumber)}`}
            >
              <StatusBadge status={status} />
              <Text style={styles.meta}>
                Contact: {String(v.contactPhone)} • {String(v.contactEmail)}
              </Text>
              <Text style={styles.meta}>
                Documents:{' '}
                {docs.map((d) => `${String(d.docType)} (${String(d.status)})`).join(', ') || 'None'}
              </Text>
              {v.rejectionReason ? (
                <Text style={styles.reason}>Reason: {String(v.rejectionReason)}</Text>
              ) : null}

              <View style={styles.actions}>
                {status !== 'APPROVED' ? (
                  <Button
                    title={status === 'PAUSED' ? 'Resume' : 'Approve'}
                    onPress={() =>
                      void handleDecision(id, status === 'PAUSED' ? 'RESUME' : 'APPROVE')
                    }
                  />
                ) : null}
                {status === 'APPROVED' ? (
                  <Button
                    title="Pause"
                    variant="secondary"
                    onPress={() => void handleDecision(id, 'PAUSE', 'Paused by admin')}
                  />
                ) : null}
                {status !== 'REJECTED' ? (
                  <Button title="Reject" variant="danger" onPress={() => setRejectVendorId(id)} />
                ) : null}
              </View>
            </Card>
          );
        })
      )}

      {changeRequests.length > 0 ? (
        <Card title="Pending Profile Change Requests">
          {changeRequests.map((cr) => (
            <View key={String(cr.id)} style={styles.crBox}>
              <Text style={styles.meta}>Changes: {JSON.stringify(cr.requestedChanges)}</Text>
              <View style={styles.actions}>
                <Button
                  title="Approve"
                  onPress={() => void handleChangeDecision(String(cr.id), 'APPROVE')}
                />
                <Button
                  title="Reject"
                  variant="danger"
                  onPress={() => void handleChangeDecision(String(cr.id), 'REJECT')}
                />
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      <AppModal
        visible={Boolean(rejectVendorId)}
        title="Reject Vendor"
        onClose={() => setRejectVendorId(null)}
      >
        <Input
          label="Rejection Reason (sent to vendor)"
          value={rejectReason}
          onChangeText={setRejectReason}
          placeholder="e.g. FSSAI certificate is blurry"
        />
        <Button
          title="Confirm Rejection"
          variant="danger"
          disabled={!rejectReason.trim()}
          onPress={() => {
            if (rejectVendorId) {
              void handleDecision(rejectVendorId, 'REJECT', rejectReason.trim());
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
  reason: { fontSize: 13, color: colors.danger, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  crBox: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8 },
});
