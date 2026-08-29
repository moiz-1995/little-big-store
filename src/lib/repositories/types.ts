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

/**
 * Repository contracts.
 *
 * This file is the seam between the application and its storage. Phase 1
 * satisfies every interface with in-memory mocks; Phase 2 satisfies the same
 * interfaces with Supabase. Nothing above this layer knows which is running.
 *
 * Every method is async even where the mock is synchronous — otherwise
 * swapping in a network-backed implementation would be a breaking change.
 */

export interface ProductRepository {
  list(query?: ProductQuery): Promise<Product[]>;
  getBySlug(slug: string): Promise<Product | null>;
  getById(id: string): Promise<Product | null>;
  getMany(ids: string[]): Promise<Product[]>;
  related(product: Product, limit?: number): Promise<Product[]>;
  search(term: string, limit?: number): Promise<Product[]>;
  /** Admin. Mutates local state in Phase 1. */
  save(product: Product): Promise<Product>;
  updateStock(productId: string, variantId: string, stock: number): Promise<void>;
  setStatus(productId: string, status: Product["status"]): Promise<void>;
}

export interface CategoryRepository {
  list(): Promise<Category[]>;
  getBySlug(slug: string): Promise<Category | null>;
}

export interface CollectionRepository {
  list(): Promise<Collection[]>;
  getBySlug(slug: string): Promise<Collection | null>;
  featured(): Promise<Collection[]>;
}

export interface OrderRepository {
  list(filter?: {
    status?: OrderStatus;
    search?: string;
    paymentMethod?: string;
    from?: string;
    to?: string;
  }): Promise<Order[]>;
  getByNumber(orderNumber: string): Promise<Order | null>;
  create(order: Order): Promise<Order>;
  updateStatus(orderNumber: string, status: OrderStatus): Promise<void>;
  updateInternalNotes(orderNumber: string, notes: string): Promise<void>;
}

export interface CustomerRepository {
  list(): Promise<Customer[]>;
}

export interface DiscountRepository {
  list(): Promise<Discount[]>;
  getByCode(code: string): Promise<Discount | null>;
}

export interface Repositories {
  products: ProductRepository;
  categories: CategoryRepository;
  collections: CollectionRepository;
  orders: OrderRepository;
  customers: CustomerRepository;
  discounts: DiscountRepository;
}
