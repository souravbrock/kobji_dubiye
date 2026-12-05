import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MEAL_TYPES, MealTypeValue, MenuSectionTypeValue } from '@kobji/shared';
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
  archiveVendorMenu,
  createVendorMenu,
  listCatalogDishes,
  listVendorMenus,
  requestNewDish,
  setVendorMenuAvailability,
  updateVendorMenu,
} from '../../src/lib/catalog-api';
import { colors, radii } from '../../src/theme/tokens';

interface DraftItem {
  catalogDishId: string;
  sectionType: MenuSectionTypeValue;
}

export default function VendorFoodScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [mealType, setMealType] = useState<MealTypeValue>('LUNCH');
  const [dishes, setDishes] = useState<Array<Record<string, unknown>>>([]);
  const [menus, setMenus] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  // Builder state
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [priceInr, setPriceInr] = useState('');
  const [label, setLabel] = useState('');
  const [isDaily, setIsDaily] = useState(true);
  const [dailyQty, setDailyQty] = useState('25');

  // New dish request modal
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [newDishName, setNewDishName] = useState('');
  const [newDishNotes, setNewDishNotes] = useState('');

  const sectionsForMeal: MenuSectionTypeValue[] =
    mealType === 'BREAKFAST' ? ['GENERAL'] : ['STARTER', 'MAIN_COURSE', 'DESSERT'];

  const loadData = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [dRes, mRes] = await Promise.all([listCatalogDishes(), listVendorMenus(accessToken)]);
      setDishes(dRes);
      setMenus(mRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load food details', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [accessToken]);

  const addDraftItem = (sectionType: MenuSectionTypeValue, catalogDishId: string) => {
    if (
      draftItems.some((i) => i.sectionType === sectionType && i.catalogDishId === catalogDishId)
    ) {
      showToast('Dish is already added to this section', 'error');
      return;
    }
    setDraftItems((prev) => [...prev, { sectionType, catalogDishId }]);
  };

  const removeDraftItem = (sectionType: MenuSectionTypeValue, catalogDishId: string) => {
    setDraftItems((prev) =>
      prev.filter((i) => !(i.sectionType === sectionType && i.catalogDishId === catalogDishId)),
    );
  };

  const resetBuilder = () => {
    setEditingMenuId(null);
    setDraftItems([]);
    setPriceInr('');
    setLabel('');
    setIsDaily(true);
  };

  const handleSaveMenu = async () => {
    if (!accessToken) return;
    const paise = Math.round(Number(priceInr) * 100);
    if (!paise || paise < 100 || draftItems.length === 0) {
      showToast('Add at least one dish and enter a valid price', 'error');
      return;
    }

    try {
      const payload = {
        mealType,
        label: label.trim() || undefined,
        vendorPricePaise: paise,
        isAvailableForDaily: isDaily,
        items: draftItems,
      };
      const saved = editingMenuId
        ? await updateVendorMenu(accessToken, editingMenuId, payload)
        : await createVendorMenu(accessToken, payload);

      const today = new Date().toISOString().slice(0, 10);
      await setVendorMenuAvailability(accessToken, String(saved.id), today, Number(dailyQty) || 0);

      showToast('Menu saved and submitted for admin approval', 'success');
      resetBuilder();
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save menu', 'error');
    }
  };

  const handleRequestNewDish = async () => {
    if (!accessToken || !newDishName.trim()) return;
    try {
      await requestNewDish(accessToken, {
        dishName: newDishName.trim(),
        mealType,
        sectionType: mealType === 'BREAKFAST' ? 'GENERAL' : 'MAIN_COURSE',
        dietaryType: 'VEG',
        notes: newDishNotes.trim() || undefined,
      });
      showToast('New dish request sent to admin', 'success');
      setDishModalOpen(false);
      setNewDishName('');
      setNewDishNotes('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send request', 'error');
    }
  };

  const mealMenus = menus.filter((m) => m.mealType === mealType);

  if (loading) return <LoadingState message="Loading menu builder..." />;

  return (
    <View style={styles.container}>
      <Tabs
        items={MEAL_TYPES.map((m) => ({ key: m, label: m }))}
        activeKey={mealType}
        onChange={(next) => {
          setMealType(next);
          resetBuilder();
        }}
      />

      <Card
        title={editingMenuId ? `Edit ${mealType} Menu` : `Create ${mealType} Menu`}
        subtitle="Select items from the master catalog. New or edited menus require admin approval."
      >
        {sectionsForMeal.map((section) => {
          const selectedInSection = draftItems.filter((i) => i.sectionType === section);
          const availableOptions = dishes
            .filter((d) => !selectedInSection.some((s) => s.catalogDishId === String(d.id)))
            .map((d) => ({
              label: `${String(d.name)} (${String(d.dietaryType)})`,
              value: String(d.id),
            }));

          return (
            <View key={section} style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>{section.replace('_', ' ')}</Text>
              {selectedInSection.map((item) => {
                const dish = dishes.find((d) => String(d.id) === item.catalogDishId);
                return (
                  <View key={item.catalogDishId} style={styles.itemRow}>
                    <Text style={styles.itemName}>{String(dish?.name ?? item.catalogDishId)}</Text>
                    <Pressable onPress={() => removeDraftItem(section, item.catalogDishId)}>
                      <Text style={styles.removeLink}>Remove</Text>
                    </Pressable>
                  </View>
                );
              })}

              <Dropdown
                placeholder={selectedInSection.length === 0 ? 'Add item' : 'Add more'}
                options={availableOptions}
                value={null}
                onChange={(dishId) => addDraftItem(section, dishId)}
              />
            </View>
          );
        })}

        <Input
          label="Menu Price (INR) — displayed as menu name"
          value={priceInr}
          onChangeText={setPriceInr}
          keyboardType="numeric"
          placeholder="e.g. 180"
        />
        <Input
          label="Optional Label (for price disambiguation)"
          value={label}
          onChangeText={setLabel}
          placeholder="e.g. Rohu Special"
        />
        <Input
          label="Today's Available Quantity"
          value={dailyQty}
          onChangeText={setDailyQty}
          keyboardType="numeric"
        />

        <Pressable style={styles.toggleRow} onPress={() => setIsDaily((v) => !v)}>
          <Text style={styles.toggleText}>
            {isDaily ? '☑ Offer for Daily Subscriptions' : '☐ Not offered for Daily Subscriptions'}
          </Text>
        </Pressable>

        <View style={styles.actions}>
          <Button
            title={editingMenuId ? 'Update Menu' : 'Save Menu'}
            onPress={() => void handleSaveMenu()}
          />
          {editingMenuId ? (
            <Button title="Cancel Edit" variant="outline" onPress={resetBuilder} />
          ) : null}
          <Button title="Request New Dish" variant="ghost" onPress={() => setDishModalOpen(true)} />
        </View>
      </Card>

      <Card title={`Your ${mealType} Menus`}>
        {mealMenus.length === 0 ? (
          <EmptyState title="No menus yet" description="Create your first menu above." />
        ) : (
          mealMenus.map((m) => {
            const id = String(m.id);
            const items = (m.items as Array<Record<string, unknown>> | undefined) ?? [];
            return (
              <View key={id} style={styles.menuCard}>
                <View style={styles.menuHeader}>
                  <Text style={styles.menuTitle}>{String(m.displayName)}</Text>
                  <StatusBadge status={String(m.approvalStatus)} />
                </View>
                <Text style={styles.meta}>
                  Daily Subscription: {m.isAvailableForDaily ? 'Yes' : 'No'}
                </Text>
                <Text style={styles.meta}>
                  Items:{' '}
                  {items
                    .map((it) => String((it.catalogDish as Record<string, unknown>)?.name ?? ''))
                    .join(', ')}
                </Text>
                <View style={styles.actions}>
                  <Button
                    title="Edit"
                    variant="outline"
                    onPress={() => {
                      setEditingMenuId(id);
                      setPriceInr(String(Number(m.vendorPricePaise) / 100));
                      setLabel(m.label ? String(m.label) : '');
                      setIsDaily(Boolean(m.isAvailableForDaily));
                      setDraftItems(
                        items.map((it) => ({
                          catalogDishId: String(it.catalogDishId),
                          sectionType: String(it.sectionType) as MenuSectionTypeValue,
                        })),
                      );
                    }}
                  />
                  <Button
                    title="Archive"
                    variant="danger"
                    onPress={async () => {
                      if (!accessToken) return;
                      await archiveVendorMenu(accessToken, id);
                      showToast('Menu archived', 'info');
                      await loadData();
                    }}
                  />
                </View>
              </View>
            );
          })
        )}
      </Card>

      <AppModal
        visible={dishModalOpen}
        title="Request New Catalog Dish"
        onClose={() => setDishModalOpen(false)}
      >
        <Input label="Dish Name" value={newDishName} onChangeText={setNewDishName} />
        <Input label="Notes (optional)" value={newDishNotes} onChangeText={setNewDishNotes} />
        <Button title="Send Request" onPress={() => void handleRequestNewDish()} />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  sectionBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: 12,
    gap: 8,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemName: { fontSize: 14, color: colors.textPrimary },
  removeLink: { fontSize: 12, fontWeight: '700', color: colors.danger },
  toggleRow: {
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  toggleText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  menuCard: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 6,
  },
  menuHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  menuTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  meta: { fontSize: 13, color: colors.textSecondary },
});
