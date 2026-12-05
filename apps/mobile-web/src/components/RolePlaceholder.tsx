import { Text } from 'react-native';
import { colors } from '../theme/tokens';
import { Card, EmptyState, StatusBadge } from './ui';

export function RolePlaceholder({
  title,
  description,
  status = 'ACTIVE',
}: {
  title: string;
  description: string;
  status?: string;
}) {
  return (
    <Card title={title} subtitle={description}>
      <StatusBadge status={status} />
      <Text style={{ fontSize: 13, color: colors.textMuted }}>
        This section is wired into the role shell and ready for feature modules in upcoming phases.
      </Text>
      <EmptyState title={title} description={description} />
    </Card>
  );
}
