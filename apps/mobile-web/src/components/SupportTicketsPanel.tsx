import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TICKET_CATEGORIES } from '@kobji/shared';
import { useAuth } from '../context/AuthContext';
import {
  createSupportTicket,
  listMySupportTickets,
  replyToSupportTicket,
} from '../lib/tickets-api';
import { colors } from '../theme/tokens';
import { Button, Card, Dropdown, Input, StatusBadge, useToast } from './ui';

export function SupportTicketsPanel() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<(typeof TICKET_CATEGORIES)[number]>('ORDER_ISSUE');
  const [message, setMessage] = useState('');
  const [replies, setReplies] = useState<Record<string, string>>({});

  const load = async () => {
    if (!accessToken) return;
    try {
      const res = await listMySupportTickets(accessToken);
      setTickets(res);
    } catch {
      // Ignore initial load error
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  return (
    <View style={styles.container}>
      <Card title="Raise a Support Ticket">
        <Dropdown
          label="Category"
          options={TICKET_CATEGORIES.map((c) => ({ label: c.replace(/_/g, ' '), value: c }))}
          value={category}
          onChange={(v) => setCategory(v as (typeof TICKET_CATEGORIES)[number])}
        />
        <Input label="Subject" value={subject} onChangeText={setSubject} />
        <Input label="Description" value={message} onChangeText={setMessage} multiline />
        <Button
          title="Submit Ticket"
          onPress={async () => {
            if (!accessToken || !subject.trim() || !message.trim()) return;
            await createSupportTicket(accessToken, {
              subject: subject.trim(),
              category,
              message: message.trim(),
            });
            showToast('Support ticket created', 'success');
            setSubject('');
            setMessage('');
            await load();
          }}
        />
      </Card>

      {tickets.map((t) => {
        const id = String(t.id);
        const msgs = (t.messages as Array<Record<string, unknown>> | undefined) ?? [];
        return (
          <Card
            key={id}
            title={`${String(t.ticketNumber)} — ${String(t.subject)}`}
            subtitle={String(t.category)}
          >
            <StatusBadge status={String(t.status)} />
            {msgs.map((m) => (
              <Text key={String(m.id)} style={styles.msg}>
                • {String(m.message)}
              </Text>
            ))}
            {t.status !== 'RESOLVED' ? (
              <View style={styles.replyRow}>
                <Input
                  placeholder="Write a reply..."
                  value={replies[id] ?? ''}
                  onChangeText={(txt) => setReplies((prev) => ({ ...prev, [id]: txt }))}
                />
                <Button
                  title="Send Reply"
                  variant="outline"
                  onPress={async () => {
                    if (!accessToken || !replies[id]?.trim()) return;
                    await replyToSupportTicket(accessToken, id, {
                      message: replies[id]!.trim(),
                      isInternalNote: false,
                    });
                    setReplies((prev) => ({ ...prev, [id]: '' }));
                    await load();
                  }}
                />
              </View>
            ) : null}
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  msg: { fontSize: 13, color: colors.textSecondary },
  replyRow: { gap: 8, marginTop: 4 },
});
