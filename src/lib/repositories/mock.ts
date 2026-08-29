import type {
  Category,
  Collection,
  Customer,
  Discount,
  Order,
  OrderStatus,
  Product,
  ProductQuery,
} from "@/lib/domain/types";
import { PRODUCTS } from "@/data/products";
import { CATEGORIES, COLLECTIONS, CATEGORY_BY_ID } from "@/data/taxonomy";
import { DEMO_ORDERS, DEMO_CUSTOMERS, DEMO_DISCOUNTS } from "@/data/orders";
import type {
  CategoryRepository,
  CollectionRepository,
  CustomerRepository,
  DiscountRepository,
  OrderRepository,
  ProductRepository,
  Repositories,
} from "./types";

/**
 * Phase-1 in-memory repositories.
 *
 * Mutations persist for the lifetime of the server process only. That is
 * deliberate: a Phase-1 "Publish" must feel real to the owner while making it
 * obvious to us that nothing is durable yet. See BACKEND_INTEGRATION_PLAN.md.
 */

// Cloned so admin edits never mutate the module-level seed arrays in place
// across hot reloads in a confusing way.
const productStore: Product[] = PRODUCTS.map((p) => structuredClone(p));
const orderStore: Order[] = DEMO_ORDERS.map((o) => structuredClone(o));

const totalStock = (p: Product) => p.variants.reduce((n, v) => n + v.stock, 0);

function sortProducts(list: Product[], sort: ProductQuery["sort"]): Product[] {
  const out = [...list];
  switch (sort) {
    case "price-asc":
      return out.sort((a, b) => a.price - b.price);
    case "price-desc":
      return out.sort((a, b) => b.price - a.price);
    case "name-asc":
      return out.sort((a, b) => a.name.localeCompare(b.name));
    case "newest":
      return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "featured":
    default:
      // Featured = badged first, then in-stock, then newest.
      return out.sort((a, b) => {
        const rank = (p: Product) =>
          (p.badge === "bestseller" ? 0 : p.badge ? 1 : 2) +
          (totalStock(p) > 0 ? 0 : 5);
        const d = rank(a) - rank(b);
        return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
      });
  }
}

class MockProductRepository implements ProductRepository {
  async list(query: ProductQuery = {}): Promise<Product[]> {
    const status = query.status ?? "published";
    let out = productStore.filter((p) => p.status === status);

    if (query.world) out = out.filter((p) => p.world === query.world);
    if (query.audience) out = out.filter((p) => p.audiences.includes(query.audience!));
    if (query.kinds?.length) out = out.filter((p) => query.kinds!.includes(p.kind));
    if (query.collectionSlug) {
      const col = COLLECTIONS.find((c) => c.slug === query.collectionSlug);
      if (col) out = out.filter((p) => p.collectionIds.includes(col.id));
    }
    if (query.categorySlugs?.length) {
      const ids = new Set(
        CATEGORIES.filter((c) => query.categorySlugs!.includes(c.slug)).map((c) => c.id)
      );
      out = out.filter((p) => ids.has(p.categoryId));
    }
    if (typeof query.minPrice === "number") out = out.filter((p) => p.price >= query.minPrice!);
    if (typeof query.maxPrice === "number") out = out.filter((p) => p.price <= query.maxPrice!);
    if (query.inStockOnly) out = out.filter((p) => totalStock(p) > 0);
    if (query.search) {
      const t = query.search.toLowerCase().trim();
      out = out.filter((p) =>
        [p.name, p.shortDescription, p.sku, CATEGORY_BY_ID.get(p.categoryId)?.name ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(t)
      );
    }

    out = sortProducts(out, query.sort);
    return query.limit ? out.slice(0, query.limit) : out;
  }

  async getBySlug(slug: string) {
    return productStore.find((p) => p.slug === slug) ?? null;
  }

  async getById(id: string) {
    return productStore.find((p) => p.id === id) ?? null;
  }

  async getMany(ids: string[]) {
    const set = new Set(ids);
    // Preserve the caller's ordering — recently-viewed depends on it.
    return ids
      .map((id) => productStore.find((p) => p.id === id))
      .filter((p): p is Product => !!p && set.has(p.id));
  }

  async related(product: Product, limit = 4) {
    const scored = productStore
      .filter((p) => p.id !== product.id && p.status === "published")
      .map((p) => {
        let score = 0;
        if (p.categoryId === product.categoryId) score += 5;
        if (p.world === product.world) score += 2;
        score += p.collectionIds.filter((c) => product.collectionIds.includes(c)).length * 2;
        // Nudge toward a similar price bracket.
        score -= Math.min(3, Math.abs(p.price - product.price) / 4000);
        return { p, score };
      })
      .sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.p);
  }

  async search(term: string, limit = 12) {
    return this.list({ search: term, limit });
  }

  async save(product: Product) {
    const i = productStore.findIndex((p) => p.id === product.id);
    const next = { ...product, updatedAt: new Date().toISOString() };
    if (i >= 0) productStore[i] = next;
    else productStore.unshift(next);
    return next;
  }

  async updateStock(productId: string, variantId: string, stock: number) {
    const p = productStore.find((x) => x.id === productId);
    const v = p?.variants.find((x) => x.id === variantId);
    if (v) {
      v.stock = Math.max(0, Math.round(stock));
      p!.updatedAt = new Date().toISOString();
    }
  }

  async setStatus(productId: string, status: Product["status"]) {
    const p = productStore.find((x) => x.id === productId);
    if (p) {
      p.status = status;
      p.updatedAt = new Date().toISOString();
    }
  }
}

class MockCategoryRepository implements CategoryRepository {
  async list(): Promise<Category[]> {
    return CATEGORIES;
  }
  async getBySlug(slug: string) {
    return CATEGORIES.find((c) => c.slug === slug) ?? null;
  }
}

class MockCollectionRepository implements CollectionRepository {
  async list(): Promise<Collection[]> {
    return COLLECTIONS;
  }
  async getBySlug(slug: string) {
    return COLLECTIONS.find((c) => c.slug === slug) ?? null;
  }
  async featured() {
    return COLLECTIONS.filter((c) => c.featured);
  }
}

class MockOrderRepository implements OrderRepository {
  async list(filter: Parameters<OrderRepository["list"]>[0] = {}) {
    let out = [...orderStore];
    if (filter.status) out = out.filter((o) => o.status === filter.status);
    if (filter.paymentMethod) out = out.filter((o) => o.paymentMethod === filter.paymentMethod);
    if (filter.from) out = out.filter((o) => o.createdAt >= filter.from!);
    if (filter.to) out = out.filter((o) => o.createdAt <= filter.to!);
    if (filter.search) {
      const t = filter.search.toLowerCase().trim();
      out = out.filter((o) =>
        [o.orderNumber, o.customer.fullName, o.customer.phone, o.customer.city]
          .join(" ")
          .toLowerCase()
          .includes(t)
      );
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getByNumber(orderNumber: string) {
    return orderStore.find((o) => o.orderNumber === orderNumber) ?? null;
  }

  async create(order: Order) {
    orderStore.unshift(order);
    return order;
  }

  async updateStatus(orderNumber: string, status: OrderStatus) {
    const o = orderStore.find((x) => x.orderNumber === orderNumber);
    if (o) o.status = status;
  }

  async updateInternalNotes(orderNumber: string, notes: string) {
    const o = orderStore.find((x) => x.orderNumber === orderNumber);
    if (o) o.internalNotes = notes;
  }
}

class MockCustomerRepository implements CustomerRepository {
  async list(): Promise<Customer[]> {
    return DEMO_CUSTOMERS;
  }
}

class MockDiscountRepository implements DiscountRepository {
  async list(): Promise<Discount[]> {
    return DEMO_DISCOUNTS;
  }
  async getByCode(code: string) {
    const c = code.trim().toUpperCase();
    return DEMO_DISCOUNTS.find((d) => d.code.toUpperCase() === c && d.active) ?? null;
  }
}

export const mockRepositories: Repositories = {
  products: new MockProductRepository(),
  categories: new MockCategoryRepository(),
  collections: new MockCollectionRepository(),
  orders: new MockOrderRepository(),
  customers: new MockCustomerRepository(),
  discounts: new MockDiscountRepository(),
};
