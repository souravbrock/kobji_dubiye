import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TICKET_STATUSES } from '@kobji/shared';
import {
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
  adminListOngoingTickets,
  adminListTicketHistory,
  adminUpdateTicketStatus,
  replyToSupportTicket,
} from '../../src/lib/tickets-api';
import { colors } from '../../src/theme/tokens';

export default function AdminTicketsScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'ONGOING' | 'HISTORY'>('ONGOING');
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [internalFlags, setInternalFlags] = useState<Record<string, boolean>>({});

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res =
        tab === 'ONGOING'
          ? await adminListOngoingTickets(accessToken)
          : await adminListTicketHistory(accessToken);
      setTickets(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load tickets', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken, tab]);

  return (
    <View style={styles.container}>
      <Tabs
        items={[
          { key: 'ONGOING', label: 'Ongoing Tickets' },
          { key: 'HISTORY', label: 'Ticket History' },
        ]}
        activeKey={tab}
        onChange={setTab}
      />

      {loading ? (
        <LoadingState message="Loading tickets..." />
      ) : tickets.length === 0 ? (
        <EmptyState title={tab === 'ONGOING' ? 'No ongoing tickets' : 'No resolved tickets yet'} />
      ) : (
        tickets.map((t) => {
          const id = String(t.id);
          const creator = t.createdBy as Record<string, unknown> | undefined;
          const msgs = (t.messages as Array<Record<string, unknown>> | undefined) ?? [];
          const isInternal = Boolean(internalFlags[id]);

          return (
            <Card
              key={id}
              title={`${String(t.ticketNumber)} — ${String(t.subject)}`}
              subtitle={`From: ${String(creator?.fullName ?? '')} (${String(creator?.role ?? '')}) • ${String(t.category)}`}
            >
              <StatusBadge status={String(t.status)} />
              {msgs.map((m) => (
                <Text key={String(m.id)} style={styles.msg}>
                  • {String(m.message)}
                </Text>
              ))}

              {tab === 'ONGOING' ? (
                <View style={styles.replyBox}>
                  <Dropdown
                    label="Update Status"
                    options={TICKET_STATUSES.map((s) => ({
                      label: s.replace(/_/g, ' '),
                      value: s,
                    }))}
                    value={String(t.status)}
                    onChange={async (nextStatus) => {
                      if (!accessToken) return;
                      await adminUpdateTicketStatus(accessToken, id, {
                        status: nextStatus as (typeof TICKET_STATUSES)[number],
                      });
                      showToast(`Ticket moved to ${nextStatus}`, 'success');
                      await load();
                    }}
                  />
                  <Input
                    placeholder="Reply or add internal note..."
                    value={replies[id] ?? ''}
                    onChangeText={(txt) => setReplies((prev) => ({ ...prev, [id]: txt }))}
                  />
                  <Pressable
                    onPress={() => setInternalFlags((prev) => ({ ...prev, [id]: !isInternal }))}
                  >
                    <Text style={styles.internalToggle}>
                      {isInternal
                        ? '☑ Internal Note (hidden from user)'
                        : '☐ Public Reply (emailed to user)'}
                    </Text>
                  </Pressable>
                  <Button
                    title="Post Message"
                    onPress={async () => {
                      if (!accessToken || !replies[id]?.trim()) return;
                      await replyToSupportTicket(accessToken, id, {
                        message: replies[id]!.trim(),
                        isInternalNote: isInternal,
                      });
                      setReplies((prev) => ({ ...prev, [id]: '' }));
                      await load();
                    }}
                  />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  msg: { fontSize: 13, color: colors.textSecondary },
  replyBox: { gap: 8, marginTop: 6 },
  internalToggle: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
});
