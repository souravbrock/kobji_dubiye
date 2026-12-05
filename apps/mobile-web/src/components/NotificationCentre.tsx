import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import {
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../lib/notifications-api';
import { colors } from '../theme/tokens';
import { Button, Card, EmptyState, LoadingState, StatusBadge } from './ui';

export function NotificationCentre() {
  const { accessToken } = useAuth();
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [unread, setUnread] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (targetPage = page) => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const [listRes, countRes] = await Promise.all([
        listMyNotifications(accessToken, targetPage, 10),
        getUnreadNotificationCount(accessToken),
      ]);
      setItems(listRes.items);
      setHasNextPage(listRes.meta.hasNextPage);
      setUnread(countRes.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(page);
  }, [accessToken, page]);

  return (
    <Card title={`Notifications (${unread} unread)`}>
      {loading ? (
        <LoadingState message="Loading notifications..." />
      ) : error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Button title="Retry" variant="outline" onPress={() => void load(page)} />
        </View>
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" />
      ) : (
        <View style={styles.list}>
          {unread > 0 ? (
            <Button
              title="Mark All Read"
              variant="outline"
              onPress={async () => {
                if (!accessToken) return;
                await markAllNotificationsRead(accessToken);
                await load(page);
              }}
            />
          ) : null}

          {items.map((n) => {
            const id = String(n.id);
            const isRead = Boolean(n.readAt);
            return (
              <View key={id} style={styles.row}>
                <View style={styles.rowHeader}>
                  <Text style={styles.title}>{String(n.title)}</Text>
                  <StatusBadge
                    status={isRead ? 'RESOLVED' : 'PENDING'}
                    label={isRead ? 'Read' : 'New'}
                  />
                </View>
                <Text style={styles.body}>{String(n.body)}</Text>
                {!isRead ? (
                  <Button
                    title="Mark Read"
                    variant="ghost"
                    onPress={async () => {
                      if (!accessToken) return;
                      await markNotificationRead(accessToken, id);
                      await load(page);
                    }}
                  />
                ) : null}
              </View>
            );
          })}

          <View style={styles.pager}>
            <Button
              title="Previous"
              variant="outline"
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            />
            <Button
              title="Next"
              variant="outline"
              disabled={!hasNextPage}
              onPress={() => setPage((p) => p + 1)}
            />
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 4 },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, flex: 1 },
  body: { fontSize: 13, color: colors.textSecondary },
  pager: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  errorBox: { gap: 8 },
  errorText: { fontSize: 13, color: colors.danger },
});
