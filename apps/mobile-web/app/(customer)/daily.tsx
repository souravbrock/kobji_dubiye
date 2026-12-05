import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  DAILY_DIETARY_OPTIONS,
  DailyDietaryOption,
  MEAL_TYPES,
  MealTypeValue,
  applyNotRequiredExclusive,
} from '@kobji/shared';
import { MapPicker, PickedLocation } from '../../src/components/MapPicker';
import {
  AppModal,
  Button,
  Card,
  Dropdown,
  Input,
  LoadingState,
  StatusBadge,
  Tabs,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { markPaymentPaid } from '../../src/lib/adhoc-api';
import {
  DailyVendorOption,
  createDailySubscription,
  listDailyVendorOptions,
  listMyDailySubscriptions,
  skipDailyPlan,
  updateDailyCells,
} from '../../src/lib/daily-api';
import { colors, radii } from '../../src/theme/tokens';

interface CellState {
  date: string;
  mealType: MealTypeValue;
  isNotRequired: boolean;
  dietaryTypes: DailyDietaryOption[];
  vendorId?: string;
  menuId?: string;
  pricePaise: number;
}

function getMonthDays(year: number, month: number): string[] {
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: count }, (_, idx) => {
    const d = String(idx + 1).padStart(2, '0');
    const m = String(month).padStart(2, '0');
    return `${year}-${m}-${d}`;
  });
}

export default function CustomerDailyScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const now = new Date();
  const [month] = useState(now.getMonth() + 1);
  const [year] = useState(now.getFullYear());
  const [weekIndex, setWeekIndex] = useState(0);
  const [location, setLocation] = useState<PickedLocation>({
    latitude: 22.5744,
    longitude: 88.4904,
    formattedAddress: 'Shukhobrishti, Action Area III, New Town, Kolkata 700135',
  });

  const [vendorOptions, setVendorOptions] = useState<DailyVendorOption[]>([]);
  const [cells, setCells] = useState<Record<string, CellState>>({});
  const [existingSub, setExistingSub] = useState<Record<string, unknown> | null>(null);
  const [isEditing, setIsEditing] = useState(true);
  const [loading, setLoading] = useState(true);

  const [activePayment, setActivePayment] = useState<Record<string, unknown> | null>(null);
  const [upiRef, setUpiRef] = useState('');

  const monthDays = useMemo(() => getMonthDays(year, month), [year, month]);
  const weeks = useMemo(() => {
    const chunks: string[][] = [];
    for (let i = 0; i < monthDays.length; i += 7) {
      chunks.push(monthDays.slice(i, i + 7));
    }
    return chunks;
  }, [monthDays]);
  const visibleDays = weeks[weekIndex] ?? [];

  const load = async () => {
    setLoading(true);
    try {
      const opts = await listDailyVendorOptions(location.latitude, location.longitude);
      setVendorOptions(opts);
      if (accessToken) {
        const subs = await listMyDailySubscriptions(accessToken);
        const current = subs.find((s) => s.month === month && s.year === year) ?? null;
        setExistingSub(current);
        if (current) {
          setIsEditing(false);
          const prefilled: Record<string, CellState> = {};
          for (const p of (current.plans as Array<Record<string, unknown>>) ?? []) {
            const d = String(p.date).slice(0, 10);
            const mt = String(p.mealType) as MealTypeValue;
            prefilled[`${d}:${mt}`] = {
              date: d,
              mealType: mt,
              isNotRequired: Boolean(p.isNotRequired),
              dietaryTypes: (
                (p.selections as Array<{ dietaryType: DailyDietaryOption }>) ?? []
              ).map((s) => s.dietaryType),
              vendorId: p.vendorId ? String(p.vendorId) : undefined,
              menuId: p.menuId ? String(p.menuId) : undefined,
              pricePaise: Number(p.customerPricePaise ?? 0),
            };
          }
          setCells(prefilled);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load Daily plan', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken, location.latitude, location.longitude]);

  const getCell = (date: string, mealType: MealTypeValue): CellState =>
    cells[`${date}:${mealType}`] ?? {
      date,
      mealType,
      isNotRequired: true,
      dietaryTypes: [],
      pricePaise: 0,
    };

  const toggleDietary = (
    date: string,
    mealType: MealTypeValue,
    option: DailyDietaryOption | 'NOT_REQUIRED',
  ) => {
    const key = `${date}:${mealType}`;
    const prev = getCell(date, mealType);
    const next = applyNotRequiredExclusive(
      { isNotRequired: prev.isNotRequired, dietaryTypes: prev.dietaryTypes },
      option,
    );
    setCells((c) => ({
      ...c,
      [key]: {
        ...prev,
        ...next,
        ...(next.isNotRequired ? { vendorId: undefined, menuId: undefined, pricePaise: 0 } : {}),
      },
    }));
  };

  const setMealVendorMenu = (date: string, mealType: MealTypeValue, composite: string) => {
    const [vendorId, menuId, priceStr] = composite.split('|');
    const key = `${date}:${mealType}`;
    const prev = getCell(date, mealType);
    setCells((c) => ({
      ...c,
      [key]: {
        ...prev,
        isNotRequired: false,
        vendorId,
        menuId,
        pricePaise: Number(priceStr ?? 0),
      },
    }));
  };

  const repeatWeekForMonth = () => {
    if (visibleDays.length === 0) return;
    const nextCells = { ...cells };
    monthDays.forEach((targetDate, idx) => {
      const templateDate = visibleDays[idx % visibleDays.length]!;
      for (const mealType of MEAL_TYPES) {
        const tmpl = getCell(templateDate, mealType);
        nextCells[`${targetDate}:${mealType}`] = {
          ...tmpl,
          date: targetDate,
        };
      }
    });
    setCells(nextCells);
    showToast('Repeated current week pattern across the month', 'success');
  };

  const estimate = useMemo(() => {
    const activeMeals = Object.values(cells).filter((c) => !c.isNotRequired && c.menuId);
    const mealsPaise = activeMeals.reduce((s, c) => s + c.pricePaise, 0);
    const deliveryPaise = activeMeals.length * 1500;
    return {
      count: activeMeals.length,
      mealsPaise,
      deliveryPaise,
      totalPaise: mealsPaise + deliveryPaise,
    };
  }, [cells]);

  const handleSubmit = async () => {
    if (!accessToken) return;
    const payloadCells = Object.values(cells).filter((c) => c.isNotRequired || c.menuId);
    if (payloadCells.length === 0) {
      showToast('Select at least one meal or mark Not Required', 'error');
      return;
    }

    try {
      if (existingSub) {
        await updateDailyCells(accessToken, String(existingSub.id), { cells: payloadCells });
        showToast('Daily plan updated', 'success');
      } else {
        const res = await createDailySubscription(accessToken, {
          month,
          year,
          address: {
            label: 'Daily Delivery',
            line1: location.formattedAddress,
            city: 'Kolkata',
            postalCode: '700135',
            latitude: location.latitude,
            longitude: location.longitude,
          },
          cells: payloadCells,
        });
        setActivePayment(res.payment);
        showToast('Subscription submitted! Pay UPI QR to activate.', 'success');
      }
      setIsEditing(false);
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save subscription', 'error');
    }
  };

  if (loading) return <LoadingState message="Loading Daily subscription..." />;

  return (
    <View style={styles.container}>
      <MapPicker label="Delivery Address" value={location} onChange={setLocation} />

      <Card
        title={`Monthly Plan (${month}/${year})`}
        subtitle={`Meals: ${estimate.count} • Meals ₹${(estimate.mealsPaise / 100).toFixed(0)} + Delivery ₹${(estimate.deliveryPaise / 100).toFixed(0)} = Total ₹${(estimate.totalPaise / 100).toFixed(0)}`}
      >
        {existingSub ? <StatusBadge status={String(existingSub.status)} /> : null}
        {!isEditing && existingSub ? (
          <View style={styles.actions}>
            <Button title="Edit Plan" onPress={() => setIsEditing(true)} />
          </View>
        ) : null}
      </Card>

      {isEditing ? (
        <>
          <Tabs
            items={weeks.map((_, idx) => ({ key: String(idx), label: `Week ${idx + 1}` }))}
            activeKey={String(weekIndex)}
            onChange={(k) => setWeekIndex(Number(k))}
          />

          <Button
            title="Repeat this week for the month"
            variant="outline"
            onPress={repeatWeekForMonth}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View style={styles.grid}>
              {visibleDays.map((date) => (
                <View key={date} style={styles.dayCol}>
                  <Text style={styles.dayHeader}>{date}</Text>
                  {MEAL_TYPES.map((mealType) => {
                    const cell = getCell(date, mealType);
                    const menuOptions = vendorOptions.flatMap((v) =>
                      v.menus
                        .filter((m) => m.mealType === mealType)
                        .map((m) => ({
                          label: `${v.vendorName} — ₹${(m.customerPricePaise / 100).toFixed(0)}`,
                          value: `${v.vendorId}|${m.menuId}|${m.customerPricePaise}`,
                        })),
                    );
                    const currentVal =
                      cell.vendorId && cell.menuId
                        ? `${cell.vendorId}|${cell.menuId}|${cell.pricePaise}`
                        : null;

                    return (
                      <View key={mealType} style={styles.mealBox}>
                        <Text style={styles.mealTitle}>{mealType}</Text>
                        <Dropdown
                          placeholder="Choose Vendor & Menu"
                          options={menuOptions}
                          value={currentVal}
                          onChange={(val) => setMealVendorMenu(date, mealType, val)}
                        />
                        {DAILY_DIETARY_OPTIONS.map((opt) => {
                          const checked = cell.dietaryTypes.includes(opt);
                          return (
                            <Pressable key={opt} onPress={() => toggleDietary(date, mealType, opt)}>
                              <Text style={styles.checkText}>
                                {checked ? '☑' : '☐'} {opt}
                              </Text>
                            </Pressable>
                          );
                        })}
                        <Pressable onPress={() => toggleDietary(date, mealType, 'NOT_REQUIRED')}>
                          <Text style={styles.notReqText}>
                            {cell.isNotRequired ? '☑' : '☐'} Not Required
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>

          <Button title="Submit Monthly Plan" onPress={() => void handleSubmit()} />
        </>
      ) : existingSub ? (
        <Card title="Scheduled Meals Summary">
          {((existingSub.plans as Array<Record<string, unknown>>) ?? [])
            .filter((p) => !p.isNotRequired)
            .slice(0, 14)
            .map((p) => (
              <View key={String(p.id)} style={styles.summaryRow}>
                <Text style={styles.meta}>
                  {String(p.date).slice(0, 10)} • {String(p.mealType)} — ₹
                  {(Number(p.customerPricePaise) / 100).toFixed(0)}
                </Text>
                {p.isSkipped ? (
                  <StatusBadge status="CANCELLED" label="SKIPPED" />
                ) : (
                  <Button
                    title="Skip"
                    variant="outline"
                    onPress={async () => {
                      if (!accessToken) return;
                      try {
                        await skipDailyPlan(accessToken, String(p.id));
                        showToast('Meal skipped', 'info');
                        await load();
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Cannot skip', 'error');
                      }
                    }}
                  />
                )}
              </View>
            ))}
        </Card>
      ) : null}

      <AppModal
        visible={Boolean(activePayment)}
        title="Pay Monthly Subscription via UPI"
        onClose={() => setActivePayment(null)}
      >
        {activePayment ? (
          <View style={styles.container}>
            <Text style={styles.dayHeader}>
              Amount: ₹{(Number(activePayment.amountPaise) / 100).toFixed(2)}
            </Text>
            <Text style={styles.meta}>{String(activePayment.upiQrPayload)}</Text>
            <Input label="Enter UPI Reference Number" value={upiRef} onChangeText={setUpiRef} />
            <Button
              title="I Have Paid"
              disabled={upiRef.trim().length < 6}
              onPress={async () => {
                if (!accessToken) return;
                await markPaymentPaid(accessToken, String(activePayment.id), {
                  upiReferenceNumber: upiRef.trim(),
                });
                showToast('Marked paid — starts once admin verifies!', 'success');
                setActivePayment(null);
              }}
            />
          </View>
        ) : null}
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  grid: { flexDirection: 'row', gap: 12 },
  dayCol: {
    width: 240,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 10,
  },
  dayHeader: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  mealBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.sm,
    padding: 8,
    gap: 6,
  },
  mealTitle: { fontSize: 12, fontWeight: '700', color: colors.primary },
  checkText: { fontSize: 12, color: colors.textPrimary },
  notReqText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  meta: { fontSize: 13, color: colors.textSecondary },
});
