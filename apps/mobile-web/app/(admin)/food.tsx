import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DIETARY_TYPES, DietaryTypeValue } from '@kobji/shared';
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
  adminCreateCategory,
  adminCreateDish,
  adminDecideMenu,
  adminListMenusGrouped,
  listCatalogCategories,
  listCatalogDishes,
} from '../../src/lib/catalog-api';
import { colors } from '../../src/theme/tokens';

export default function AdminFoodScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'MENUS' | 'CATALOG'>('MENUS');
  const [loading, setLoading] = useState(true);
  const [groupedMenus, setGroupedMenus] = useState<
    Array<{
      vendorId: string;
      businessName: string;
      vendorStatus: string;
      menus: Array<Record<string, unknown>>;
    }>
  >([]);
  const [categories, setCategories] = useState<Array<Record<string, unknown>>>([]);
  const [dishes, setDishes] = useState<Array<Record<string, unknown>>>([]);

  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [dishName, setDishName] = useState('');
  const [dishCategoryId, setDishCategoryId] = useState('');
  const [dishDiet, setDishDiet] = useState<DietaryTypeValue>('VEG');

  const loadAll = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [gRes, cRes, dRes] = await Promise.all([
        adminListMenusGrouped(accessToken, 'ALL'),
        listCatalogCategories(),
        listCatalogDishes(),
      ]);
      setGroupedMenus(gRes);
      setCategories(cRes);
      setDishes(dRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load food data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [accessToken]);

  const handleMenuDecision = async (
    menuId: string,
    decision: 'APPROVE' | 'REJECT' | 'PAUSE' | 'RESUME',
  ) => {
    if (!accessToken) return;
    try {
      await adminDecideMenu(accessToken, menuId, {
        decision,
        reason: decision === 'REJECT' ? 'Does not meet catalog guidelines' : undefined,
      });
      showToast(`Menu ${decision.toLowerCase()}d`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const handleAddCategory = async () => {
    if (!accessToken || !catName.trim() || !catSlug.trim()) return;
    try {
      await adminCreateCategory(accessToken, {
        name: catName.trim(),
        slug: catSlug.trim(),
        sectionType: 'MAIN_COURSE',
        sortOrder: categories.length + 1,
      });
      showToast('Category added', 'success');
      setCatName('');
      setCatSlug('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add category', 'error');
    }
  };

  const handleAddDish = async () => {
    if (!accessToken || !dishName.trim() || !dishCategoryId) return;
    try {
      await adminCreateDish(accessToken, {
        categoryId: dishCategoryId,
        name: dishName.trim(),
        dietaryType: dishDiet,
      });
      showToast('Dish added to master catalog', 'success');
      setDishName('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add dish', 'error');
    }
  };

  if (loading) return <LoadingState message="Loading food & catalog..." />;

  return (
    <View style={styles.container}>
      <Tabs
        items={[
          { key: 'MENUS', label: 'Vendor Menus (Grouped)' },
          { key: 'CATALOG', label: 'Master Catalog' },
        ]}
        activeKey={tab}
        onChange={setTab}
      />

      {tab === 'MENUS' ? (
        groupedMenus.length === 0 ? (
          <EmptyState title="No vendor menus submitted yet" />
        ) : (
          groupedMenus.map((group) => (
            <Card
              key={group.vendorId}
              title={group.businessName}
              subtitle={`Vendor status: ${group.vendorStatus}`}
            >
              {group.menus.map((m) => {
                const id = String(m.id);
                const status = String(m.approvalStatus);
                return (
                  <View key={id} style={styles.menuRow}>
                    <View style={styles.menuHeader}>
                      <Text style={styles.menuTitle}>
                        {String(m.mealType)} — {String(m.displayName)}
                      </Text>
                      <StatusBadge status={status} />
                    </View>
                    <View style={styles.actions}>
                      {status !== 'APPROVED' ? (
                        <Button
                          title={status === 'PAUSED' ? 'Resume' : 'Approve'}
                          onPress={() =>
                            void handleMenuDecision(id, status === 'PAUSED' ? 'RESUME' : 'APPROVE')
                          }
                        />
                      ) : null}
                      {status === 'APPROVED' ? (
                        <Button
                          title="Pause"
                          variant="secondary"
                          onPress={() => void handleMenuDecision(id, 'PAUSE')}
                        />
                      ) : null}
                      {status !== 'REJECTED' ? (
                        <Button
                          title="Reject"
                          variant="danger"
                          onPress={() => void handleMenuDecision(id, 'REJECT')}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </Card>
          ))
        )
      ) : (
        <View style={styles.container}>
          <Card title="Add Catalog Category">
            <Input label="Category Name" value={catName} onChangeText={setCatName} />
            <Input label="Slug (kebab-case)" value={catSlug} onChangeText={setCatSlug} />
            <Button title="Create Category" onPress={() => void handleAddCategory()} />
          </Card>

          <Card title="Add Catalog Dish">
            <Dropdown
              label="Category"
              options={categories.map((c) => ({ label: String(c.name), value: String(c.id) }))}
              value={dishCategoryId}
              onChange={setDishCategoryId}
            />
            <Input label="Dish Name" value={dishName} onChangeText={setDishName} />
            <Dropdown
              label="Dietary Tag"
              options={DIETARY_TYPES.map((d) => ({ label: d, value: d }))}
              value={dishDiet}
              onChange={(v) => setDishDiet(v as DietaryTypeValue)}
            />
            <Button title="Add Dish" onPress={() => void handleAddDish()} />
          </Card>

          <Card title={`Master Catalog (${dishes.length} dishes)`}>
            {dishes.map((d) => (
              <View key={String(d.id)} style={styles.dishRow}>
                <Text style={styles.menuTitle}>{String(d.name)}</Text>
                <StatusBadge status={String(d.dietaryType)} />
              </View>
            ))}
          </Card>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  menuRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 8,
  },
  menuHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  menuTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dishRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
});
