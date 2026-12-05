import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, radii } from '../../theme/tokens';

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  keyExtractor: (row: T) => string;
  emptyText?: string;
}

export function DataTable<T>({
  columns,
  rows,
  keyExtractor,
  emptyText = 'No records found',
}: DataTableProps<T>) {
  const { width } = useWindowDimensions();
  const isCompact = width < 720;

  if (rows.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  if (isCompact) {
    return (
      <View style={styles.compactList}>
        {rows.map((row) => (
          <View key={keyExtractor(row)} style={styles.compactCard}>
            {columns.map((col) => (
              <View key={col.key} style={styles.compactRow}>
                <Text style={styles.compactHeader}>{col.header}</Text>
                <View style={styles.compactValue}>{col.render(row)}</View>
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.table}>
      <View style={styles.headerRow}>
        {columns.map((col) => (
          <View key={col.key} style={styles.cell}>
            <Text style={styles.headerText}>{col.header}</Text>
          </View>
        ))}
      </View>
      {rows.map((row) => (
        <View key={keyExtractor(row)} style={styles.dataRow}>
          {columns.map((col) => (
            <View key={col.key} style={styles.cell}>
              {col.render(row)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cell: { flex: 1, padding: 12, justifyContent: 'center' },
  headerText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  compactList: { gap: 10 },
  compactCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
  },
  compactRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  compactHeader: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  compactValue: { alignItems: 'flex-end' },
  emptyBox: {
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  emptyText: { fontSize: 14, color: colors.textMuted },
});
