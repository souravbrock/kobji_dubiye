import {
  CreateCatalogCategoryInput,
  CreateCatalogDishInput,
  FoodApprovalDecisionInput,
  NewDishRequestInput,
  UpsertVendorMenuInput,
} from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function catalogRequest<T>(
  path: string,
  accessToken?: string,
  options: { method?: string; body?: string } = {},
): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const msg = Array.isArray(data.message)
      ? data.message.join(', ')
      : typeof data.message === 'string'
        ? data.message
        : `Request failed (${response.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export function listCatalogCategories() {
  return catalogRequest<Array<Record<string, unknown>>>('/catalog/categories');
}

export function listCatalogDishes() {
  return catalogRequest<Array<Record<string, unknown>>>('/catalog/dishes');
}

export function listVendorMenus(accessToken: string) {
  return catalogRequest<Array<Record<string, unknown>>>('/vendor/menus', accessToken);
}

export function createVendorMenu(accessToken: string, input: UpsertVendorMenuInput) {
  return catalogRequest<Record<string, unknown>>('/vendor/menus', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateVendorMenu(
  accessToken: string,
  menuId: string,
  input: UpsertVendorMenuInput,
) {
  return catalogRequest<Record<string, unknown>>(`/vendor/menus/${menuId}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function archiveVendorMenu(accessToken: string, menuId: string) {
  return catalogRequest<Record<string, unknown>>(`/vendor/menus/${menuId}/archive`, accessToken, {
    method: 'POST',
  });
}

export function setVendorMenuAvailability(
  accessToken: string,
  menuId: string,
  date: string,
  availableQty: number,
) {
  return catalogRequest<Record<string, unknown>>(
    `/vendor/menus/${menuId}/availability`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ date, availableQty }),
    },
  );
}

export function requestNewDish(accessToken: string, input: NewDishRequestInput) {
  return catalogRequest<Record<string, unknown>>('/vendor/dish-requests', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminCreateCategory(accessToken: string, input: CreateCatalogCategoryInput) {
  return catalogRequest<Record<string, unknown>>('/admin/catalog/categories', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminCreateDish(accessToken: string, input: CreateCatalogDishInput) {
  return catalogRequest<Record<string, unknown>>('/admin/catalog/dishes', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListMenusGrouped(accessToken: string, status = 'ALL') {
  return catalogRequest<
    Array<{
      vendorId: string;
      businessName: string;
      vendorStatus: string;
      menus: Array<Record<string, unknown>>;
    }>
  >(`/admin/food/menus?status=${encodeURIComponent(status)}`, accessToken);
}

export function adminDecideMenu(
  accessToken: string,
  menuId: string,
  input: FoodApprovalDecisionInput,
) {
  return catalogRequest<Record<string, unknown>>(
    `/admin/food/menus/${menuId}/decision`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}
