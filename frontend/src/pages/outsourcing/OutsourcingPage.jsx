import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import GenericTable from "@/components/GenericTable";
import { getAuditColumn } from "@/utils/audit";
import { Badge } from "@/components/ui/badge";
import { ActiveFilterChips } from "@/components/ActiveFilterChips";
import { Copy, Plus, Search, Calendar, Package, Tag, Hash, Building2, CheckCircle2, ShoppingCart, PaintBucket, ChevronsUpDown, Check, AlertCircle, Trash2, Settings, Download, X, Edit, ChevronDown, ChevronUp, LayoutGrid, ClipboardPaste, Table as TableIcon, Truck, PackageCheck, ListChecks, History as HistoryIcon, Scale, RotateCcw, Filter, Printer } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
// Alert dialog component not present; use Dialog for confirmations
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { outsourcingService } from "@/services/outsourcing.service";
import { orderService } from "@/services/order.service";
import { productService } from "@/services/product.service";
import { supplierService } from "@/services/supplier.service";
import { PremiumDatePicker } from "@/components/PremiumDatePicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateTime } from "luxon";

import ExcelJS from 'exceljs';
import { useAuth } from "../../context/AuthContext";
import { useUrlState } from "../../hooks/useUrlFilters";


export default function OutsourcingPage() {
  const [activeTab, setActiveTab] = useUrlState("activeTab", "plating");
  const { hasPermission } = useAuth();

  return (
    <div className="space-y-6  mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-4 bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm">
        <div className="flex flex-col">
          <h2 className="text-2xl font-black text-zinc-950 tracking-tight">Gia công ngoài</h2>
          <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mt-1">Quản lý xuất/nhập hàng gia công (Xi mạ & Đóng gói)</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-6">
        <div className="flex justify-start">
          <TabsList className="flex flex-row h-12 bg-zinc-100 p-1 border border-zinc-200 shadow-inner rounded-full w-full max-w-lg">
            <TabsTrigger
              value="plating"
              className={cn(
                "flex-1 h-full font-black text-xs rounded-full transition-all duration-300 group gap-2",
                activeTab === "plating"
                  ? "bg-white text-indigo-600 shadow-lg shadow-indigo-100/50"
                  : "text-zinc-500 hover:bg-white/50 hover:text-zinc-700"
              )}
            >
              <PaintBucket className={cn("w-4 h-4 transition-transform duration-300", activeTab === "plating" ? "scale-110" : "opacity-60")} />
              Xi mạ - Sơn
            </TabsTrigger>
            <TabsTrigger
              value="packaging"
              className={cn(
                "flex-1 h-full font-black text-xs rounded-full transition-all duration-300 group gap-2",
                activeTab === "packaging"
                  ? "bg-white text-indigo-600 shadow-lg shadow-indigo-100/50"
                  : "text-zinc-500 hover:bg-white/50 hover:text-zinc-700"
              )}
            >
              <Package className={cn("w-4 h-4 transition-transform duration-300", activeTab === "packaging" ? "scale-110" : "opacity-60")} />
              Đóng gói
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 min-w-0">
          <TabsContent value="plating" className="mt-0 outline-none animate-in fade-in slide-in-from-bottom-2 duration-500">
            <OutsourcingContent type="PLATING" setActiveTab={setActiveTab} />
          </TabsContent>
          <TabsContent value="packaging" className="mt-0 outline-none animate-in fade-in slide-in-from-bottom-2 duration-500">
            <OutsourcingContent type="PACKAGING" setActiveTab={setActiveTab} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

function OutsourcingContent({ type, setActiveTab }) {
  // Keyed per type: PLATING has an "in" sub-tab that PACKAGING does not, so a shared key could leave an invalid tab after switching
  const [subTab, setSubTab] = useUrlState(`${type.toLowerCase()}SubTab`, "history");
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  useEffect(() => {
    fetchData();
  }, []);

  // Nhận bàn giao từ "Nhập về gộp": nếu có dữ liệu chờ đóng gói, tự mở tab SL Đóng gói
  useEffect(() => {
    if (type === "PACKAGING") {
      try {
        if (sessionStorage.getItem("outsourcing_packaging_prefill")) setSubTab("out");
      } catch { /* ignore */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const fetchData = async () => {
    try {
      const [resOrders, resProducts, resSuppliers] = await Promise.all([
        orderService.getAll({ limit: 500 }),
        productService.getAll({ limit: 500 }),
        supplierService.getAll({ limit: 500 })
      ]);
      setOrders(resOrders.data || []);
      setProducts(resProducts.data || []);
      setSuppliers(resSuppliers || []);
    } catch (error) {
      toast.error("Lỗi khi tải dữ liệu");
    }
  };

  return (
    <Card className="border-zinc-200 shadow-sm bg-white rounded-2xl overflow-visible">
      <CardHeader className="p-0 border-b border-zinc-100 bg-white">
        <div className="px-6 pt-5 pb-0">
          <Tabs value={subTab} onValueChange={setSubTab} className="w-full">
            <TabsList className="flex h-auto w-full justify-start gap-6 bg-transparent p-0 border-0 rounded-none shadow-none">
              {[
                { value: "history", label: "Danh sách", Icon: ListChecks, show: true },
                { value: "out", label: type === "PACKAGING" ? "SL Đóng gói" : "Phiếu đi", Icon: Truck, show: true },
                { value: "in", label: "Phiếu về", Icon: PackageCheck, show: type !== "PACKAGING" },
              ].filter(t => t.show).map(({ value, label, Icon }) => {
                const active = subTab === value;
                return (
                  <TabsTrigger
                    key={value}
                    value={value}
                    className={cn(
                      "relative h-11 gap-2 rounded-none border-0 bg-transparent px-1 text-xs font-black uppercase tracking-widest shadow-none transition-colors",
                      "data-[state=active]:bg-transparent data-[state=active]:shadow-none",
                      active ? "text-indigo-600" : "text-zinc-400 hover:text-zinc-700"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                    <span className={cn(
                      "absolute inset-x-0 -bottom-px h-0.5 rounded-full transition-all",
                      active ? "bg-indigo-600" : "bg-transparent"
                    )} />
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent className="p-6 md:p-8">
        {subTab === "out" && <OutboundTicketForm type={type} orders={orders} products={products} suppliers={suppliers} />}
        {subTab === "in" && type !== 'PACKAGING' && <InboundTab type={type} orders={orders} products={products} suppliers={suppliers} setActiveTab={setActiveTab} />}
        {subTab === "history" && <OutsourcingHistory type={type} orders={orders} products={products} suppliers={suppliers} />}
      </CardContent>
    </Card>
  );
}

function SupplierSelect({ value, onChange, suppliers }) {
  const selected = suppliers.find(s => String(s.id) === String(value));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          className={cn(
            "w-full h-10 justify-between bg-white border-zinc-200 shadow-sm",
            !value ? "text-zinc-500 font-medium" : "text-zinc-900 font-bold"
          )}
        >
          <div className="flex items-center gap-2 truncate">
            <Building2 className={cn("h-4 w-4 shrink-0", value ? "text-blue-600" : "text-zinc-400")} />
            <span className="truncate">
              {value && selected ? selected.name : "Chọn nhà cung cấp"}
            </span>
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 shadow-xl border-zinc-200 rounded-xl" align="start">
        <Command className="w-full">
          <CommandInput placeholder="Tìm nhà cung cấp..." />
          <CommandList className="max-h-64 p-1">
            <CommandEmpty className="py-4 text-center text-xs font-bold text-zinc-400">Không tìm thấy NCC</CommandEmpty>
            <CommandGroup>
              {suppliers.map((s) => (
                <CommandItem
                  key={s.id}
                  value={`${s.code} ${s.name}`}
                  onSelect={() => onChange(String(s.id))}
                  className="px-3 py-2.5 rounded-lg cursor-pointer aria-selected:bg-blue-50 aria-selected:text-blue-700 mb-1"
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-black text-blue-600">{s.code}</span>
                    <span className="text-sm font-semibold text-zinc-700 truncate">{s.name}</span>
                  </div>
                  <Check className={cn("ml-auto h-4 w-4 text-blue-600", String(value) === String(s.id) ? "opacity-100" : "opacity-0")} />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function OrderSelect({ value, onChange, orders }) {
  const selectedOrder = orders.find(o => String(o.id) === String(value));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          className={cn(
            "w-full h-10 justify-between bg-white border-zinc-200 shadow-sm",
            !value ? "text-zinc-500 font-medium" : "text-zinc-900 font-bold"
          )}
        >
          <div className="flex items-center gap-2 truncate">
            <ShoppingCart className={cn("h-4 w-4 shrink-0", value ? "text-blue-600" : "text-zinc-400")} />
            <span className="truncate">
              {value && selectedOrder ? (selectedOrder.order_code ? `${selectedOrder.order_code} - ${selectedOrder.name}` : selectedOrder.name) : "Chọn ĐH"}
            </span>
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 shadow-xl border-zinc-200 rounded-xl" align="start">
        <Command className="w-full">
          <CommandInput placeholder="Tìm mã PC hoặc tên..." />
          <CommandList className="max-h-64 p-1">
            <CommandEmpty className="py-4 text-center text-xs font-bold text-zinc-400">Không tìm thấy đơn hàng</CommandEmpty>
            <CommandGroup>
              {orders.map((o) => (
                <CommandItem
                  key={o.id}
                  value={`${o.order_code || ''} ${o.name || ''}`.trim()}
                  onSelect={() => onChange(String(o.id))}
                  className="px-3 py-2.5 rounded-lg cursor-pointer aria-selected:bg-blue-50 aria-selected:text-blue-700 mb-1"
                >
                  <div className="flex flex-col">
                    {o.order_code && <span className="text-xs font-black text-blue-600">{o.order_code}</span>}
                    <span className="text-sm font-semibold text-zinc-700 truncate">{o.name}</span>
                  </div>
                  <Check className={cn("ml-auto h-4 w-4 text-blue-600", String(value) === String(o.id) ? "opacity-100" : "opacity-0")} />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function ProductSelect({ value, onChange, products }) {
  const selectedProduct = products.find(p => String(p.id) === String(value));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          className={cn(
            "w-full h-10 justify-between bg-white border-zinc-200 shadow-sm",
            !value ? "text-zinc-500 font-medium" : "text-zinc-900 font-bold"
          )}
        >
          <div className="flex items-center gap-2 truncate">
            <Package className={cn("h-4 w-4 shrink-0", value ? "text-indigo-600" : "text-zinc-400")} />
            <span className="truncate">
              {value && selectedProduct ? selectedProduct.name : "Chọn MH"}
            </span>
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 shadow-xl border-zinc-200 rounded-xl" align="start">
        <Command className="w-full">
          <CommandInput placeholder="Tìm mã hàng..." />
          <CommandList className="max-h-64 p-1">
            <CommandEmpty className="py-4 text-center text-xs font-bold text-zinc-400">Không tìm thấy mã hàng</CommandEmpty>
            <CommandGroup>
              {products.map((p) => (
                <CommandItem
                  key={p.id}
                  value={p.name}
                  onSelect={() => onChange(String(p.id))}
                  className="px-3 py-2.5 rounded-lg cursor-pointer aria-selected:bg-indigo-50 aria-selected:text-indigo-700 mb-1"
                >
                  <span className="text-sm font-bold truncate">{p.name}</span>
                  <Check className={cn("ml-auto h-4 w-4 text-indigo-600", String(value) === String(p.id) ? "opacity-100" : "opacity-0")} />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// Quantity of a product inside an order (same source as the SL Order auto-fill)
const getProductOrderQty = (orders, orderId, productId) => {
  const order = orders.find(o => String(o.id) === String(orderId));
  const product = order?.products?.find(p => String(p.id) === String(productId));
  return product?.quantity ? parseFloat(product.quantity) : null;
};

const PROCESSING_TYPES = ["Xi", "Mạ", "Sơn", "Ly tâm"];

const createEmptyItem = () => ({
  id: Date.now() + Math.floor(Math.random() * 100000),
  order_id: "",
  product_id: "",
  order_quantity: "",
  processing_type: "",
  output_kind: "main",
  quantity_out: "",
  accessory_quantity: "",
  gross_weight: "",
  pallet_weight: "",
  net_weight: "",
  notes: "",
  packing_specification: "",
  package_count: "",
  unit_net_weight: "",
});

const createDefaultForm = () => ({
  supplier_id: "",
  dispatch_date: DateTime.now().toFormat("yyyy-MM-dd"),
  expected_return_date: DateTime.now().plus({ days: 3 }).toFormat("yyyy-MM-dd"),
});

const getOutputValue = (item) => (item.output_kind === "accessory" ? item.accessory_quantity : item.quantity_out);
const isItemFilled = (item) => !!(item.order_id || item.product_id || item.order_quantity || item.quantity_out || item.accessory_quantity || item.gross_weight || item.notes);
const sumField = (items, key) => items.reduce((s, i) => s + (parseFloat(i[key]) || 0), 0);
const fmtNum = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const fmtDateVN = (iso) => (iso ? DateTime.fromFormat(iso, "yyyy-MM-dd").toFormat("dd/MM/yyyy") : "—");

const findOrderById = (orders, id) => orders.find(o => String(o.id) === String(id));
const findOrderLabel = (orders, id) => {
  const o = findOrderById(orders, id);
  return o ? (o.order_code || o.name || "") : "";
};
const findProductName = (orders, products, item) =>
  findOrderById(orders, item.order_id)?.products?.find(p => String(p.id) === String(item.product_id))?.name
  || products.find(p => String(p.id) === String(item.product_id))?.name
  || "";

function SectionLabel({ children }) {
  return <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-2">{children}</p>;
}

function SummaryRow({ label, value }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-zinc-100 last:border-0">
      <span className="text-zinc-500 font-medium">{label}</span>
      <span className="font-bold text-zinc-900">{value}</span>
    </div>
  );
}

function OutboundTicketForm({ type, orders, products, suppliers }) {
  const isPackaging = type === "PACKAGING";
  const draftKey = `outsourcing_draft_${type}`;
  const formRef = useRef(null);

  const [savedDraft] = useState(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || "null");
      return draft && Array.isArray(draft.items) && draft.items.length > 0 ? draft : null;
    } catch {
      return null;
    }
  });

  // Dữ liệu điền sẵn khi bàn giao từ "Nhập về gộp" (chỉ cho Đóng gói)
  const [packagingPrefill] = useState(() => {
    if (type !== "PACKAGING") return null;
    try {
      const p = JSON.parse(sessionStorage.getItem("outsourcing_packaging_prefill") || "null");
      if (Array.isArray(p) && p.length > 0) {
        sessionStorage.removeItem("outsourcing_packaging_prefill");
        return p;
      }
    } catch { /* ignore */ }
    return null;
  });

  const [formData, setFormData] = useState(() => ({
    ...(savedDraft?.formData || createDefaultForm()),
    dispatch_date: DateTime.now().toFormat("yyyy-MM-dd"),
  }));
  const [items, setItems] = useState(() => {
    if (packagingPrefill) {
      return packagingPrefill.map(p => ({
        ...createEmptyItem(),
        order_id: String(p.order_id || ""),
        product_id: String(p.product_id || ""),
        order_quantity: p.order_quantity != null ? String(p.order_quantity) : "",
        quantity_out: p.quantity_out != null ? String(p.quantity_out) : "",
        output_kind: "main",
      }));
    }
    return savedDraft?.items || [createEmptyItem()];
  });
  const [loading, setLoading] = useState(false);
  const [createdTicket, setCreatedTicket] = useState(null);
  const [remainingQuantities, setRemainingQuantities] = useState({});
  const [invalidItemIds, setInvalidItemIds] = useState([]);
  const [collapsedIds, setCollapsedIds] = useState({});
  const [viewMode, setViewMode] = useState("cards");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isDirty = !!formData.supplier_id || items.some(isItemFilled);

  const fetchRemainingQuantity = async (itemId, orderId, productId) => {
    if (!orderId || !productId) {
      setRemainingQuantities(prev => ({ ...prev, [itemId]: null }));
      return;
    }
    try {
      const res = await outsourcingService.getRemainingQuantity(orderId, productId, type);
      setRemainingQuantities(prev => ({ ...prev, [itemId]: res.remaining }));
    } catch {
      setRemainingQuantities(prev => ({ ...prev, [itemId]: null }));
    }
  };

  const handleItemChange = (id, field, value) => {
    setInvalidItemIds(prev => prev.filter(x => x !== id));
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item;
      const next = { ...item, [field]: value };
      if (field === "gross_weight" || field === "pallet_weight") {
        const g = parseFloat(next.gross_weight || 0);
        const p = parseFloat(next.pallet_weight || 0);
        next.net_weight = (g - p).toFixed(2);
      }
      if (field === "quantity_out" && value) {
        next.accessory_quantity = "";
        next.output_kind = "main";
      }
      if (field === "accessory_quantity" && value) {
        next.quantity_out = "";
        next.output_kind = "accessory";
      }
      return next;
    }));
  };

  const setOutputKind = (id, kind) => {
    setItems(prev => prev.map(item => item.id === id ? {
      ...item,
      output_kind: kind,
      quantity_out: kind === "main" ? item.quantity_out : "",
      accessory_quantity: kind === "accessory" ? item.accessory_quantity : "",
    } : item));
  };

  const handleOrderChange = (item, v) => {
    handleItemChange(item.id, "order_id", v);
    const selectedOrder = findOrderById(orders, v);
    if (selectedOrder?.products && item.product_id) {
      const matched = selectedOrder.products.find(p => String(p.id) === String(item.product_id));
      if (matched?.quantity) handleItemChange(item.id, "order_quantity", parseFloat(matched.quantity));
    }
    fetchRemainingQuantity(item.id, v, item.product_id);
  };

  const handleProductChange = (item, v) => {
    handleItemChange(item.id, "product_id", v);
    if (item.order_id) {
      const selectedOrder = findOrderById(orders, item.order_id);
      const matched = selectedOrder?.products?.find(p => String(p.id) === String(v));
      if (matched?.quantity) handleItemChange(item.id, "order_quantity", parseFloat(matched.quantity));
    }
    fetchRemainingQuantity(item.id, item.order_id, v);
  };

  const addItem = () => setItems(prev => [...prev, createEmptyItem()]);

  const removeItem = (id) => setItems(prev => (prev.length > 1 ? prev.filter(i => i.id !== id) : prev));

  const duplicateItem = (item) => {
    const copy = { ...item, id: Date.now() + Math.floor(Math.random() * 100000) };
    setItems(prev => {
      const idx = prev.findIndex(i => i.id === item.id);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    if (copy.order_id && copy.product_id) fetchRemainingQuantity(copy.id, copy.order_id, copy.product_id);
  };

  const toggleCollapse = (id) => setCollapsedIds(prev => ({ ...prev, [id]: !prev[id] }));

  const itemSummary = (item) => {
    const parts = [findOrderLabel(orders, item.order_id), findProductName(orders, products, item)];
    const out = parseFloat(getOutputValue(item));
    if (out) parts.push(`SL ${fmtNum(out)}`);
    return parts.filter(Boolean).join(" · ") || "Chưa nhập";
  };

  const handlePasteRows = (e) => {
    if (isPackaging) return;
    const text = e.clipboardData?.getData("text") || "";
    if (!text.includes("\t") && !text.includes("\n")) return;
    e.preventDefault();
    const rows = text.split(/\r?\n/).filter(r => r.trim() !== "").map(r => r.split("\t"));
    if (rows.length === 0) return;
    let unmatched = 0;
    const newItems = rows.map(cols => {
      const cell = (i) => (cols[i] ?? "").trim();
      const orderKey = cell(0).toLowerCase();
      const order = orders.find(o => (o.order_code || "").toLowerCase() === orderKey || (o.name || "").toLowerCase() === orderKey);
      const productKey = cell(1).toLowerCase();
      const product = (order?.products || []).find(p => (p.name || "").toLowerCase() === productKey)
        || products.find(p => (p.name || "").toLowerCase() === productKey);
      if (!order || !product) unmatched += 1;
      const autoQty = order && product?.quantity ? String(parseFloat(product.quantity)) : "";
      const item = {
        ...createEmptyItem(),
        order_id: order ? String(order.id) : "",
        product_id: product ? String(product.id) : "",
        order_quantity: cell(2) || autoQty,
        processing_type: PROCESSING_TYPES.includes(cell(3)) ? cell(3) : "",
        quantity_out: cell(4),
        accessory_quantity: cell(5),
        package_count: cell(6),
        gross_weight: cell(7),
        pallet_weight: cell(8),
        unit_net_weight: cell(9),
        notes: cell(10),
      };
      item.output_kind = item.accessory_quantity && !item.quantity_out ? "accessory" : "main";
      item.net_weight = ((parseFloat(item.gross_weight) || 0) - (parseFloat(item.pallet_weight) || 0)).toFixed(2);
      return item;
    });
    setItems(prev => {
      const base = prev.length === 1 && !isItemFilled(prev[0]) ? [] : prev;
      return [...base, ...newItems];
    });
    newItems.forEach(item => {
      if (item.order_id && item.product_id) fetchRemainingQuantity(item.id, item.order_id, item.product_id);
    });
    toast.success(`Đã dán ${newItems.length} dòng`);
    if (unmatched > 0) toast.warning(`${unmatched} dòng không khớp Đơn hàng/Mã hàng, vui lòng chọn lại`);
  };

  const validate = () => {
    if (!isPackaging && !formData.supplier_id) {
      toast.error("Vui lòng chọn Nhà cung cấp");
      return false;
    }
    const badIds = items
      .filter(i => !i.order_id || !i.product_id || (!isPackaging && !getOutputValue(i)))
      .map(i => i.id);
    setInvalidItemIds(badIds);
    if (badIds.length > 0) {
      toast.error("Vui lòng điền Đơn hàng, Mã hàng" + (!isPackaging ? " và SL Xuất (BP chính hoặc Phụ kiện)" : "") + " cho tất cả các phần!");
      return false;
    }
    if (!isPackaging && !formData.expected_return_date) {
      toast.error("Vui lòng nhập Ngày dự kiến về");
      return false;
    }
    if (!isPackaging && formData.dispatch_date && formData.expected_return_date < formData.dispatch_date) {
      toast.error("Ngày dự kiến về không được trước Ngày xuất đi");
      return false;
    }
    return true;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) setConfirmOpen(true);
  };

  const createTicket = async () => {
    setConfirmOpen(false);
    setLoading(true);
    setCreatedTicket(null);
    try {
      const payload = {
        ...formData,
        type,
        dispatch_date: formData.dispatch_date && !isPackaging ? DateTime.fromFormat(formData.dispatch_date, "yyyy-MM-dd").toISO() : null,
        expected_return_date: formData.expected_return_date && !isPackaging ? DateTime.fromFormat(formData.expected_return_date, "yyyy-MM-dd").toISO() : null,
        items: items.map(item => {
          const { output_kind: _outputKind, ...rest } = item;
          return rest;
        }),
      };
      if (isPackaging) payload.supplier_id = null;
      const res = await outsourcingService.create(payload);
      setCreatedTicket(res);
      toast.success(isPackaging ? "Lưu số lượng đóng gói thành công!" : "Tạo phiếu đi thành công!");
      setItems([createEmptyItem()]);
      setRemainingQuantities({});
      setInvalidItemIds([]);
      setCollapsedIds({});
    } catch (error) {
      toast.error("Lỗi khi tạo phiếu đi");
    } finally {
      setLoading(false);
    }
  };

  const clearDraft = () => {
    if (!window.confirm("Xóa toàn bộ nội dung đang nhập?")) return;
    setFormData(createDefaultForm());
    setItems([createEmptyItem()]);
    setRemainingQuantities({});
    setInvalidItemIds([]);
    setCollapsedIds({});
    localStorage.removeItem(draftKey);
    toast.success("Đã xóa nháp");
  };

  // Enter moves focus to the next field instead of submitting the form
  const handleFormKeyDown = (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.target.tagName !== "INPUT") return;
    if (["button", "submit", "checkbox"].includes(e.target.type)) return;
    // Ignore inputs inside portaled popovers (command search, date picker): they bubble up through React
    if (e.target.closest("[cmdk-root], [data-radix-popper-content-wrapper], [role='dialog']")) return;
    e.preventDefault();
    const fields = Array.from(
      formRef.current.querySelectorAll('input:not([disabled]):not([readonly]), [role="combobox"]')
    ).filter(el => el.offsetParent !== null);
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) next.focus();
  };

  // Restore remaining-quantity badges for a restored draft
  useEffect(() => {
    items.forEach(i => {
      if (i.order_id && i.product_id) fetchRemainingQuantity(i.id, i.order_id, i.product_id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isDirty) localStorage.setItem(draftKey, JSON.stringify({ formData, items }));
    else localStorage.removeItem(draftKey);
  }, [formData, items, isDirty, draftKey]);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const totalOut = items.reduce((s, i) => s + (parseFloat(getOutputValue(i)) || 0), 0);
  const totalPackages = sumField(items, "package_count");
  const totalGross = sumField(items, "gross_weight");
  const totalNet = sumField(items, "net_weight");
  const supplierName = suppliers.find(s => String(s.id) === String(formData.supplier_id))?.name || "—";

  const renderCard = (item, index) => {
    const invalid = invalidItemIds.includes(item.id);
    const isCollapsed = !!collapsedIds[item.id];
    const remaining = remainingQuantities[item.id];
    const remainingNum = remaining == null ? null : Number(remaining);
    const outputKey = item.output_kind === "accessory" ? "accessory_quantity" : "quantity_out";
    const orderQty = parseFloat(item.order_quantity) || 0;
    const outQty = parseFloat(getOutputValue(item)) || 0;
    const ratio = orderQty > 0 ? outQty / orderQty : 0;
    const toneClass = ratio > 1 ? "bg-amber-500" : "bg-emerald-500";
    const hasAutoQty = !!item.order_id && !!item.product_id && getProductOrderQty(orders, item.order_id, item.product_id) != null;
    const productOptions = item.order_id ? (findOrderById(orders, item.order_id)?.products || []) : products;

    return (
      <div
        key={item.id}
        className={cn(
          "rounded-2xl border bg-zinc-50/60 transition-colors",
          invalid ? "border-red-400 ring-1 ring-red-200" : "border-zinc-200"
        )}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-200/70">
          <button
            type="button"
            onClick={() => toggleCollapse(item.id)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left"
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" /> : <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />}
            <span className="text-xs font-black text-zinc-700 uppercase tracking-widest whitespace-nowrap">Phần {index + 1}</span>
            {isCollapsed && <span className="text-xs font-semibold text-zinc-500 truncate">{itemSummary(item)}</span>}
          </button>
          <Button type="button" variant="ghost" size="icon" title="Nhân bản phần" onClick={() => duplicateItem(item)} className="h-8 w-8 text-zinc-400 hover:text-indigo-600">
            <Copy className="w-4 h-4" />
          </Button>
          {items.length > 1 && (
            <Button type="button" variant="ghost" size="icon" title="Xóa phần" onClick={() => removeItem(item.id)} className="h-8 w-8 text-zinc-400 hover:text-red-500">
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>

        {!isCollapsed && (
          <div className="p-5 space-y-6">
            {/* Khối 1: Hàng hóa */}
            <div>
              <SectionLabel>Hàng hóa</SectionLabel>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold text-zinc-500 uppercase">Đơn hàng *</Label>
                  <OrderSelect value={item.order_id} onChange={v => handleOrderChange(item, v)} orders={orders} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold text-zinc-500 uppercase">Mã hàng *</Label>
                  <ProductSelect value={item.product_id} onChange={v => handleProductChange(item, v)} products={productOptions} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold text-zinc-500 uppercase">SL Order</Label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="0"
                    className="h-10 font-medium bg-white"
                    value={item.order_quantity}
                    onChange={e => handleItemChange(item.id, "order_quantity", e.target.value)}
                  />
                  {hasAutoQty && <p className="text-[10px] text-zinc-400 font-medium">Tự lấy từ ĐH khi chọn MH, có thể sửa</p>}
                </div>
                {isPackaging ? (
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-zinc-500 uppercase">Quy cách đóng thùng</Label>
                    <Input
                      placeholder="VD: 24 cái/thùng"
                      className="h-10 font-bold bg-white"
                      value={item.packing_specification || ""}
                      onChange={e => handleItemChange(item.id, "packing_specification", e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-zinc-500 uppercase">Loại hình</Label>
                    <Select value={item.processing_type || undefined} onValueChange={v => handleItemChange(item.id, "processing_type", v)}>
                      <SelectTrigger className="h-10 font-medium w-full bg-white">
                        <SelectValue placeholder="Chọn loại" />
                      </SelectTrigger>
                      <SelectContent>
                        {PROCESSING_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              {item.order_id && item.product_id && remainingNum != null && (
                <p className={cn("mt-3 text-xs font-bold", remainingNum > 0 ? "text-orange-700" : "text-emerald-700")}>
                  {remainingNum > 0 ? `Còn thiếu: ${fmtNum(remainingNum)}` : "Đã đủ số lượng đơn hàng"}
                </p>
              )}
            </div>

            {/* Khối 2: Số lượng xuất / đóng gói */}
            {isPackaging ? (
              <div>
                <SectionLabel>SL Đóng gói *</SectionLabel>
                <Input
                  type="number"
                  min="0"
                  placeholder="0"
                  className="h-10 font-bold max-w-xs"
                  value={item.quantity_out}
                  onChange={e => handleItemChange(item.id, "quantity_out", e.target.value)}
                />
              </div>
            ) : (
              <div>
                <SectionLabel>Số lượng xuất</SectionLabel>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  <div className="space-y-2">
                    <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1">
                      {[
                        { key: "main", label: "BP chính", active: "bg-blue-600 text-white shadow-sm" },
                        { key: "accessory", label: "PK / Hàng lỗi", active: "bg-amber-500 text-white shadow-sm" },
                      ].map(opt => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setOutputKind(item.id, opt.key)}
                          className={cn(
                            "h-8 px-3 rounded-lg text-xs font-bold transition-all",
                            item.output_kind === opt.key ? opt.active : "text-zinc-500 hover:text-zinc-700"
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <Input
                      type="number"
                      min="0"
                      placeholder="0"
                      className="h-10 font-bold max-w-xs"
                      value={getOutputValue(item)}
                      onChange={e => handleItemChange(item.id, outputKey, e.target.value)}
                    />
                    <p className="text-[10px] text-zinc-400">Chỉ nhập một loại xuất cho mỗi phần.</p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
                      <span>Tiến độ so với SL Order</span>
                      <span>
                        {orderQty > 0 ? `${fmtNum(outQty)} / ${fmtNum(orderQty)} · ${Math.round(ratio * 100)}%` : "Nhập SL Order để xem"}
                      </span>
                    </div>
                    <div className="relative h-2.5 rounded-full bg-zinc-200 overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all duration-300", toneClass)}
                        style={{ width: `${Math.min(ratio, 1) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Khối 3: Đóng gói & trọng lượng */}
            {!isPackaging && (
              <div>
                <SectionLabel>Đóng gói & trọng lượng</SectionLabel>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-zinc-500 uppercase">Kiện hàng</Label>
                    <Input type="number" min="0" placeholder="0" className="h-10" value={item.package_count} onChange={e => handleItemChange(item.id, "package_count", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-zinc-500 uppercase">Gross Weight (kg)</Label>
                    <Input type="number" min="0" step="0.01" placeholder="0.00" className="h-10" value={item.gross_weight} onChange={e => handleItemChange(item.id, "gross_weight", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-zinc-500 uppercase">Pallet Weight (kg)</Label>
                    <Input type="number" min="0" step="0.01" placeholder="0.00" className="h-10" value={item.pallet_weight} onChange={e => handleItemChange(item.id, "pallet_weight", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-zinc-500 uppercase">KL tịnh (kg/cái)</Label>
                    <Input type="number" min="0" step="0.01" placeholder="0.00" className="h-10" value={item.unit_net_weight} onChange={e => handleItemChange(item.id, "unit_net_weight", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-zinc-500 uppercase">Net Weight (kg)</Label>
                    <Input type="number" step="0.01" placeholder="0.00" className="h-10 bg-zinc-100/50 font-bold" readOnly value={item.net_weight} />
                    <p className="text-[10px] text-zinc-400 font-medium">= Gross Weight − Pallet Weight</p>
                  </div>
                </div>
                <div className="mt-4 space-y-1.5">
                  <Label className="text-[10px] font-bold text-zinc-500 uppercase">Ghi chú</Label>
                  <Input placeholder="Chi tiết..." className="h-10" value={item.notes} onChange={e => handleItemChange(item.id, "notes", e.target.value)} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderTable = () => {
    const cellInput = "h-9 text-xs px-2";
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white overflow-x-auto" onPaste={handlePasteRows}>
        <Table className="min-w-[1100px] text-xs">
          <TableHeader>
            <TableRow className="bg-zinc-50 hover:bg-zinc-50">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="min-w-[180px]">Đơn hàng *</TableHead>
              <TableHead className="min-w-[160px]">Mã hàng *</TableHead>
              <TableHead className="w-24">SL Order</TableHead>
              {isPackaging ? (
                <>
                  <TableHead className="min-w-[140px]">Quy cách</TableHead>
                  <TableHead className="w-28">SL Đóng gói *</TableHead>
                </>
              ) : (
                <>
                  <TableHead className="w-32">Loại hình</TableHead>
                  <TableHead className="w-24">SL BP chính</TableHead>
                  <TableHead className="w-24">SL PK/Lỗi</TableHead>
                  <TableHead className="w-20">Kiện</TableHead>
                  <TableHead className="w-24">Gross</TableHead>
                  <TableHead className="w-24">Pallet</TableHead>
                  <TableHead className="w-24">KL tịnh</TableHead>
                  <TableHead className="w-24">Net</TableHead>
                  <TableHead className="min-w-[140px]">Ghi chú</TableHead>
                </>
              )}
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item, index) => {
              const invalid = invalidItemIds.includes(item.id);
              const productOptions = item.order_id ? (findOrderById(orders, item.order_id)?.products || []) : products;
              return (
                <TableRow key={item.id} className={cn(invalid && "bg-red-50")}>
                  <TableCell className="text-center font-bold text-zinc-400">{index + 1}</TableCell>
                  <TableCell>
                    <OrderSelect value={item.order_id} onChange={v => handleOrderChange(item, v)} orders={orders} />
                  </TableCell>
                  <TableCell>
                    <ProductSelect value={item.product_id} onChange={v => handleProductChange(item, v)} products={productOptions} />
                  </TableCell>
                  <TableCell>
                    <Input type="number" min="0" className={cellInput} value={item.order_quantity} onChange={e => handleItemChange(item.id, "order_quantity", e.target.value)} />
                  </TableCell>
                  {isPackaging ? (
                    <>
                      <TableCell>
                        <Input className={cellInput} value={item.packing_specification || ""} onChange={e => handleItemChange(item.id, "packing_specification", e.target.value)} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" className={cellInput} value={item.quantity_out} onChange={e => handleItemChange(item.id, "quantity_out", e.target.value)} />
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell>
                        <Select value={item.processing_type || undefined} onValueChange={v => handleItemChange(item.id, "processing_type", v)}>
                          <SelectTrigger className="h-9 text-xs w-full bg-white">
                            <SelectValue placeholder="Chọn loại" />
                          </SelectTrigger>
                          <SelectContent>
                            {PROCESSING_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" className={cellInput} value={item.quantity_out} onChange={e => handleItemChange(item.id, "quantity_out", e.target.value)} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" className={cellInput} value={item.accessory_quantity} onChange={e => handleItemChange(item.id, "accessory_quantity", e.target.value)} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" className={cellInput} value={item.package_count} onChange={e => handleItemChange(item.id, "package_count", e.target.value)} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" step="0.01" className={cellInput} value={item.gross_weight} onChange={e => handleItemChange(item.id, "gross_weight", e.target.value)} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" step="0.01" className={cellInput} value={item.pallet_weight} onChange={e => handleItemChange(item.id, "pallet_weight", e.target.value)} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" step="0.01" className={cellInput} value={item.unit_net_weight} onChange={e => handleItemChange(item.id, "unit_net_weight", e.target.value)} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" step="0.01" readOnly className={cn(cellInput, "bg-zinc-100/50 font-bold")} value={item.net_weight} />
                      </TableCell>
                      <TableCell>
                        <Input className={cellInput} value={item.notes} onChange={e => handleItemChange(item.id, "notes", e.target.value)} />
                      </TableCell>
                    </>
                  )}
                  <TableCell>
                    <Button type="button" variant="ghost" size="icon" title="Nhân bản phần" onClick={() => duplicateItem(item)} className="h-8 w-8 text-zinc-400 hover:text-indigo-600">
                      <Copy className="w-4 h-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" title="Xóa phần" disabled={items.length <= 1} onClick={() => removeItem(item.id)} className="h-8 w-8 text-zinc-400 hover:text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <form ref={formRef} onSubmit={handleSubmit} onKeyDown={handleFormKeyDown}>
        {!isPackaging && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-6 pb-6 border-b border-zinc-100">
            <div className="space-y-2">
              <Label className="text-xs font-black text-zinc-500 uppercase tracking-widest">Nhà cung cấp <span className="text-red-500">*</span></Label>
              <SupplierSelect
                value={formData.supplier_id}
                onChange={v => setFormData(f => ({ ...f, supplier_id: v }))}
                suppliers={suppliers}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-zinc-500 uppercase tracking-widest">Ngày xuất đi</Label>
              <PremiumDatePicker
                date={formData.dispatch_date}
                onSelect={d => setFormData(f => ({ ...f, dispatch_date: d }))}
                placeholder="Chọn ngày xuất"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-zinc-500 uppercase tracking-widest">Ngày dự kiến về <span className="text-red-500">*</span></Label>
              <PremiumDatePicker
                date={formData.expected_return_date}
                onSelect={d => setFormData(f => ({ ...f, expected_return_date: d }))}
                placeholder="Chọn ngày về"
              />
            </div>
          </div>
        )}

        <div className="pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Label className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
              <Package className="w-5 h-5 text-indigo-600" />
              Danh sách hàng hóa
            </Label>
            <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={cn(
                  "h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all",
                  viewMode === "cards" ? "bg-white text-indigo-600 shadow-sm" : "text-zinc-500 hover:text-zinc-700"
                )}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Thẻ
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={cn(
                  "h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all",
                  viewMode === "table" ? "bg-white text-indigo-600 shadow-sm" : "text-zinc-500 hover:text-zinc-700"
                )}
              >
                <TableIcon className="w-3.5 h-3.5" /> Bảng
              </button>
            </div>
          </div>

          {viewMode === "table" && !isPackaging && (
            <p className="text-[11px] text-zinc-400 font-medium flex items-center gap-1.5">
              <ClipboardPaste className="w-3.5 h-3.5" />
              Bấm vào bảng rồi Ctrl+V để dán từ Excel. Thứ tự 11 cột: Đơn hàng, Mã hàng, SL Order, Loại hình, SL BP chính, SL PK, Kiện, Gross, Pallet, KL tịnh, Ghi chú.
            </p>
          )}

          {viewMode === "cards"
            ? items.map((item, index) => renderCard(item, index))
            : renderTable()}

          <Button type="button" onClick={addItem} variant="outline" className="w-full gap-2 text-indigo-600 border-indigo-200 hover:bg-indigo-50 font-bold border-dashed">
            <Plus className="w-4 h-4" />
            Thêm phần
          </Button>
        </div>

        <div className="sticky bottom-0 z-40 mt-8 -mx-6 md:-mx-8 px-6 md:px-8 py-4 bg-white/95 backdrop-blur border-t border-zinc-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold text-zinc-500">
            <span>{items.length} phần</span>
            <span>
              Tổng SL {isPackaging ? "đóng gói" : "xuất"}: <b className="text-zinc-950 font-black">{fmtNum(totalOut)}</b>
            </span>
            {!isPackaging && (
              <>
                <span>Kiện: <b className="text-zinc-950 font-black">{fmtNum(totalPackages)}</b></span>
                <span>Gross: <b className="text-zinc-950 font-black">{fmtNum(totalGross)} kg</b></span>
                <span>Net: <b className="text-zinc-950 font-black">{fmtNum(totalNet)} kg</b></span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isDirty && (
              <Button type="button" variant="ghost" onClick={clearDraft} className="h-12 px-4 text-zinc-500 hover:text-red-600 font-bold gap-2">
                <Trash2 className="w-4 h-4" />
                Xóa nháp
              </Button>
            )}
            <Button
              type="submit"
              disabled={loading}
              className="h-12 px-8 bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 text-base shadow-lg shadow-blue-600/20"
            >
              <Plus className="w-5 h-5" />
              {isPackaging ? "Lưu SL đóng gói" : "Tạo phiếu xuất gia công"}
            </Button>
          </div>
        </div>
      </form>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xác nhận {isPackaging ? "ghi nhận SL đóng gói" : "tạo phiếu đi"}</DialogTitle>
            <DialogDescription>Kiểm tra lại thông tin trước khi gửi.</DialogDescription>
          </DialogHeader>
          <div className="text-sm">
            {!isPackaging && (
              <>
                <SummaryRow label="Nhà cung cấp" value={supplierName} />
                <SummaryRow label="Ngày xuất đi" value={fmtDateVN(formData.dispatch_date)} />
                <SummaryRow label="Ngày dự kiến về" value={fmtDateVN(formData.expected_return_date)} />
              </>
            )}
            <SummaryRow label="Số phần" value={items.length} />
            <SummaryRow label={isPackaging ? "Tổng SL đóng gói" : "Tổng SL xuất"} value={fmtNum(totalOut)} />
            {!isPackaging && (
              <>
                <SummaryRow label="Tổng kiện" value={fmtNum(totalPackages)} />
                <SummaryRow label="Tổng Net (kg)" value={fmtNum(totalNet)} />
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>Quay lại</Button>
            <Button type="button" onClick={createTicket} disabled={loading} className="bg-blue-600 hover:bg-blue-700 text-white font-bold">
              Xác nhận
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {createdTicket && (
        <div className="p-6 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl relative overflow-hidden shadow-sm animate-in zoom-in-95 duration-300">
          <div className="absolute top-0 w-2 h-full left-0 bg-emerald-500"></div>
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            </div>
            <h3 className="font-bold text-emerald-900 text-lg">{isPackaging ? "Ghi nhận SL đóng gói thành công!" : "Tạo phiếu thành công!"}</h3>
          </div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-white p-5 rounded-xl border border-emerald-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)] gap-4">
            <div>
              <p className="text-[10px] font-black tracking-widest text-zinc-400 uppercase mb-1 flex items-center gap-1.5">
                <Hash className="w-3 h-3" /> Mã Phiếu
              </p>
              <p className="text-3xl font-black text-slate-800 font-['Outfit'] tracking-tight">{createdTicket.ticket_code}</p>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(createdTicket.ticket_code);
                toast.success("Đã copy mã phiếu!");
              }}
              className="gap-2 text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 font-bold h-11 px-6 shadow-sm"
            >
              <Copy className="w-4 h-4" />
              Sao chép mã
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const TICKET_STATUS_META = {
  COMPLETED: { label: "Hoàn thành", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  PARTIAL: { label: "Nhập một phần", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  PENDING: { label: "Đang chờ", cls: "bg-zinc-100 text-zinc-600 border-zinc-200" },
};
const getStatusMeta = (status) => TICKET_STATUS_META[status] || TICKET_STATUS_META.PENDING;

function KpiTile({ label, value, tone = "text-zinc-950", hint }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
      <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">{label}</p>
      <p className={cn("mt-1 text-2xl font-black tabular-nums", tone)}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] font-medium text-zinc-400">{hint}</p>}
    </div>
  );
}

function ProgressBar({ value, max, className }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
      <div className={cn("h-full rounded-full transition-all duration-500", className)} style={{ width: `${pct}%` }} />
    </div>
  );
}

function InboundTicketForm({ type }) {
  const [searchCode, setSearchCode] = useState("");
  const [ticketData, setTicketData] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [returnFormData, setReturnFormData] = useState({});
  const [loadingReturn, setLoadingReturn] = useState(false);

  const [editingHistoryId, setEditingHistoryId] = useState(null);
  const [editingHistoryData, setEditingHistoryData] = useState({});
  const [showEditHistoryDialog, setShowEditHistoryDialog] = useState(false);
  const [isSavingHistory, setIsSavingHistory] = useState(false);

  const [deleteHistoryId, setDeleteHistoryId] = useState(null);
  const [showDeleteHistoryDialog, setShowDeleteHistoryDialog] = useState(false);
  const [isDeletingHistory, setIsDeletingHistory] = useState(false);

  const items = ticketData?.items || [];
  const totalOut = parseFloat(ticketData?.quantity_out || 0);
  const totalReturned = parseFloat(ticketData?.total_returned || 0);
  const totalRemaining = Math.max(0, totalOut - totalReturned);
  const totalAccessoryOut = items.reduce((s, i) => s + (parseFloat(i.accessory_quantity) || 0), 0);
  const statusMeta = getStatusMeta(ticketData?.status);

  const getItemRemaining = (item) =>
    Math.max(0, parseFloat(item.quantity_out || 0) - parseFloat(item.total_returned || 0));

  const handleSearch = async () => {
    if (!searchCode.trim()) return;
    setLoadingSearch(true);
    setTicketData(null);
    try {
      const res = await outsourcingService.getByCode(searchCode.trim());
      if (res.ticket.type !== type) {
        toast.warning(`Chú ý: Mã phiếu này thuộc loại ${res.ticket.type === "PLATING" ? "Xi mạ" : "Đóng gói"}`);
      }
      setTicketData(res.ticket);
      setHistory(res.history || []);
      setReturnFormData({});
    } catch (error) {
      toast.error("Không tìm thấy mã phiếu hoặc có lỗi xảy ra");
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleReturnFormChange = (itemId, field, value) => {
    setReturnFormData(prev => {
      const existing = prev[itemId] || {};
      const updated = { ...existing, [field]: value };
      if (field === "gross_weight" || field === "pallet_weight") {
        const g = parseFloat(updated.gross_weight || 0);
        const p = parseFloat(updated.pallet_weight || 0);
        updated.net_weight = updated.gross_weight || updated.pallet_weight ? (g - p).toFixed(2) : "";
      }
      return { ...prev, [itemId]: updated };
    });
  };

  const handleAddReturn = async (itemId) => {
    const data = returnFormData[itemId] || {};
    const qtyReturned = parseFloat(data.quantity_returned || 0);
    const qtyAccessory = parseFloat(data.accessory_quantity_returned || 0);
    if (!qtyReturned && !qtyAccessory) {
      toast.warning("Vui lòng nhập ít nhất một số lượng (BP chính hoặc PK/Hàng lỗi)");
      return;
    }
    setLoadingReturn(true);
    try {
      await outsourcingService.addReturn(ticketData.id, { ticket_item_id: itemId, ...data });
      toast.success("Đã cập nhật lượng nhập về!");
      setReturnFormData(prev => ({ ...prev, [itemId]: undefined }));
      handleSearch();
    } catch (error) {
      toast.error("Lỗi khi nhập bổ sung");
    } finally {
      setLoadingReturn(false);
    }
  };

  const openEditHistory = (h) => {
    setEditingHistoryId(h.id);
    setEditingHistoryData({
      quantity_returned: h.quantity_returned || "",
      accessory_quantity_returned: h.accessory_quantity_returned || "",
      gross_weight: h.gross_weight || "",
      pallet_weight: h.pallet_weight || "",
      net_weight: h.net_weight || "",
      missing_weight: h.missing_weight || "",
      notes: h.notes || "",
    });
    setShowEditHistoryDialog(true);
  };

  const refreshHistory = async () => {
    const res = await outsourcingService.getByCode(searchCode.trim());
    setHistory(res.history || []);
  };

  const handleSaveHistory = async () => {
    if (!editingHistoryId) return;
    if (!editingHistoryData.quantity_returned && !editingHistoryData.accessory_quantity_returned) {
      toast.error("Vui lòng nhập ít nhất một số lượng (BP chính hoặc PK/Hàng lỗi)");
      return;
    }
    setIsSavingHistory(true);
    try {
      await outsourcingService.updateReturn(editingHistoryId, {
        quantity_returned: parseFloat(editingHistoryData.quantity_returned),
        accessory_quantity_returned: editingHistoryData.accessory_quantity_returned ? parseFloat(editingHistoryData.accessory_quantity_returned) : 0,
        gross_weight: editingHistoryData.gross_weight ? parseFloat(editingHistoryData.gross_weight) : null,
        pallet_weight: editingHistoryData.pallet_weight ? parseFloat(editingHistoryData.pallet_weight) : null,
        net_weight: editingHistoryData.net_weight ? parseFloat(editingHistoryData.net_weight) : null,
        missing_weight: editingHistoryData.missing_weight ? parseFloat(editingHistoryData.missing_weight) : null,
        notes: editingHistoryData.notes || "",
      });
      await refreshHistory();
      toast.success("Cập nhật lịch sử nhập thành công!");
      setShowEditHistoryDialog(false);
      setEditingHistoryId(null);
      setEditingHistoryData({});
    } catch (error) {
      toast.error(error?.response?.data?.message || "Lỗi khi cập nhật lịch sử");
    } finally {
      setIsSavingHistory(false);
    }
  };

  const handleDeleteHistory = async () => {
    if (!deleteHistoryId) return;
    setIsDeletingHistory(true);
    try {
      await outsourcingService.deleteReturn(deleteHistoryId);
      await refreshHistory();
      toast.success("Xóa lịch sử nhập thành công!");
      setShowDeleteHistoryDialog(false);
      setDeleteHistoryId(null);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Lỗi khi xóa lịch sử");
    } finally {
      setIsDeletingHistory(false);
    }
  };

  // Item card: totals, progress, and the return form grouped by quantity / weight
  const renderReturnItem = (item, idx) => {
    const draft = returnFormData[item.id] || {};
    const out = parseFloat(item.quantity_out || 0);
    const returned = parseFloat(item.total_returned || 0);
    const remaining = getItemRemaining(item);
    const done = out > 0 && remaining <= 0;
    const overBp = parseFloat(draft.quantity_returned || 0) > remaining;

    return (
      <div key={item.id} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-zinc-100 p-5 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-black text-zinc-600">Phần {idx + 1}</span>
              {item.processing_type && (
                <span className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{item.processing_type}</span>
              )}
              {done && <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Đã đủ</span>}
            </div>
            <p className="truncate font-bold text-slate-800">
              {item.product_name} <span className="mx-1 text-zinc-400">•</span> {item.order_name || item.order_code}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-zinc-500">
              {item.package_count ? <span>Kiện: <b className="text-blue-600">{item.package_count}</b></span> : null}
              {item.unit_net_weight ? <span>KL tịnh: <b className="text-amber-600">{item.unit_net_weight} kg/cái</b></span> : null}
              {item.accessory_quantity > 0 && <span>Xuất PK: <b className="text-amber-600">{item.accessory_quantity}</b></span>}
            </div>
            {item.notes && (
              <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs italic text-zinc-600">Ghi chú phiếu đi: {item.notes}</p>
            )}
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-6 text-right">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Xuất BP</p>
              <p className="font-black tabular-nums text-slate-800">{out}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Đã về</p>
              <p className="font-black tabular-nums text-indigo-600">{returned}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Còn lại</p>
              <p className={cn("font-black tabular-nums", remaining > 0 ? "text-orange-600" : "text-emerald-600")}>{remaining}</p>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <ProgressBar value={returned} max={out} className={done ? "bg-emerald-500" : "bg-indigo-600"} />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase text-blue-700">Nhập BP chính</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={draft.quantity_returned || ""}
                onChange={e => handleReturnFormChange(item.id, "quantity_returned", e.target.value)}
                className={cn("h-10 font-bold border-blue-200 focus-visible:ring-blue-600", overBp && "border-red-400 text-red-600")}
              />
              {overBp && <p className="text-[10px] font-bold text-red-600">Vượt số còn lại ({remaining})</p>}
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase text-amber-700">Nhập PK/Hàng lỗi</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={draft.accessory_quantity_returned || ""}
                onChange={e => handleReturnFormChange(item.id, "accessory_quantity_returned", e.target.value)}
                className="h-10 font-bold border-amber-200 focus-visible:ring-amber-600"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase text-zinc-500">KG thiếu / thừa</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={draft.missing_weight || ""}
                onChange={e => handleReturnFormChange(item.id, "missing_weight", e.target.value)}
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase text-zinc-500">Gross (kg)</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={draft.gross_weight || ""}
                onChange={e => handleReturnFormChange(item.id, "gross_weight", e.target.value)}
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase text-zinc-500">Pallet (kg)</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={draft.pallet_weight || ""}
                onChange={e => handleReturnFormChange(item.id, "pallet_weight", e.target.value)}
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase text-zinc-500">Net (kg)</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                readOnly
                value={draft.net_weight || ""}
                className="h-10 bg-zinc-100/60 font-bold"
              />
              <p className="text-[10px] font-medium text-zinc-400">= Gross − Pallet</p>
            </div>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <Input
              placeholder="Ghi chú nhập về"
              value={draft.notes || ""}
              onChange={e => handleReturnFormChange(item.id, "notes", e.target.value)}
              className="h-10 flex-1"
            />
            <Button
              onClick={() => handleAddReturn(item.id)}
              disabled={loadingReturn}
              className="h-10 gap-2 bg-indigo-600 px-6 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <Check className="h-4 w-4" /> Xác nhận nhập
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Tra cứu */}
      <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 md:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="flex-1 space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Tra cứu phiếu đi</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                placeholder="Nhập mã phiếu, VD: PRO-ABC-20042026-001"
                value={searchCode}
                onChange={e => setSearchCode(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSearch()}
                className="h-11 bg-white pl-10 font-['Outfit'] font-bold"
              />
            </div>
          </div>
          <Button
            onClick={handleSearch}
            disabled={loadingSearch || !searchCode.trim()}
            className="h-11 gap-2 bg-indigo-600 px-8 font-bold text-white shadow-md hover:bg-indigo-700"
          >
            <Search className="h-4 w-4" />
            {loadingSearch ? "Đang tra cứu..." : "Tra cứu"}
          </Button>
        </div>
      </div>

      {ticketData && (
        <div className="flex flex-col gap-8 animate-in slide-in-from-bottom-4 duration-500">
          {/* Header phiếu */}
          <div className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-['Outfit'] text-xl font-black text-indigo-600">{ticketData.ticket_code}</span>
                <span className={cn("rounded-md border px-2.5 py-0.5 text-[11px] font-black uppercase tracking-widest", statusMeta.cls)}>
                  {statusMeta.label}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-semibold text-zinc-600">
                <span className="flex items-center gap-1.5"><Building2 className="h-4 w-4 text-zinc-400" />{ticketData.supplier || "—"}</span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-zinc-400" />
                  {ticketData.dispatch_date && DateTime.fromISO(ticketData.dispatch_date).toFormat("dd/MM/yyyy")}
                  <span className="text-zinc-400">→</span>
                  {ticketData.expected_return_date && DateTime.fromISO(ticketData.expected_return_date).toFormat("dd/MM/yyyy")}
                </span>
              </div>
            </div>
            <div className="w-full md:w-64">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-zinc-500">
                <span>Tiến độ nhập về</span>
                <span className="tabular-nums">{totalOut > 0 ? Math.round((totalReturned / totalOut) * 100) : 0}%</span>
              </div>
              <ProgressBar value={totalReturned} max={totalOut} className={totalRemaining <= 0 && totalOut > 0 ? "bg-emerald-500" : "bg-indigo-600"} />
            </div>
          </div>

          {/* KPI */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiTile label="Tổng xuất BP" value={fmtNum(totalOut)} hint={`${items.length} phần`} />
            <KpiTile label="Đã về BP" value={fmtNum(totalReturned)} tone="text-indigo-600" />
            <KpiTile label="Còn lại" value={fmtNum(totalRemaining)} tone={totalRemaining > 0 ? "text-orange-600" : "text-emerald-600"} hint={totalRemaining > 0 ? "Chưa nhập đủ" : "Đã nhập đủ"} />
            <KpiTile label="Xuất PK / Lỗi" value={fmtNum(totalAccessoryOut)} tone="text-amber-600" />
          </div>

          {/* Danh sách phần */}
          <div className="space-y-4">
            <h4 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-slate-800">
              <Settings className="h-4 w-4 text-zinc-400" />
              Các phần cần nhập về
            </h4>
            {items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-300 p-8 text-center text-sm font-medium text-zinc-400">Phiếu này chưa có phần hàng nào.</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
                {items.map((item, idx) => renderReturnItem(item, idx))}
              </div>
            )}
          </div>

          {/* Lịch sử nhập */}
          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
              <h3 className="flex items-center gap-2 font-extrabold text-slate-800">
                <HistoryIcon className="h-4 w-4 text-zinc-400" />
                Lịch sử nhập
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">{history.length}</span>
              </h3>
            </div>

            {history.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
                <AlertCircle className="h-9 w-9 text-zinc-300" />
                <p className="text-sm font-medium text-zinc-500">Chưa có bản ghi nào</p>
                <p className="max-w-xs text-xs text-zinc-400">Nhập số lượng ở các phần phía trên để ghi nhận lịch sử.</p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {history.map((h, i) => (
                  <li key={h.id} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-zinc-50/60">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-100 text-[11px] font-black text-emerald-700">
                      #{history.length - i}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3">
                        <span className="text-lg font-black tabular-nums text-emerald-600">+{h.quantity_returned}</span>
                        {h.accessory_quantity_returned > 0 && (
                          <span className="text-xs font-bold text-amber-600">PK +{h.accessory_quantity_returned}</span>
                        )}
                        {h.net_weight ? <span className="text-xs font-semibold text-zinc-500">Net {h.net_weight} kg</span> : null}
                      </div>
                      <p className="truncate text-xs font-semibold text-zinc-600">{h.product_name}</p>
                      {h.notes && <p className="truncate text-[11px] italic text-zinc-400">{h.notes}</p>}
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-[11px] font-bold text-zinc-500">{DateTime.fromISO(h.returned_at).setLocale("vi-VN").toFormat("dd/MM HH:mm")}</p>
                      <p className="text-[10px] text-zinc-400">{h.created_by_username || "Hệ thống"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button type="button" variant="ghost" size="icon" title="Chỉnh sửa" onClick={() => openEditHistory(h)} className="h-8 w-8 text-indigo-600 hover:bg-indigo-50">
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Xóa"
                        onClick={() => { setDeleteHistoryId(h.id); setShowDeleteHistoryDialog(true); }}
                        className="h-8 w-8 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Dialog sửa lịch sử */}
      <Dialog open={showEditHistoryDialog} onOpenChange={setShowEditHistoryDialog}>
        <DialogContent className="rounded-2xl border border-zinc-200 bg-white shadow-xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-800">Chỉnh sửa lịch sử nhập</DialogTitle>
            <DialogDescription className="text-sm font-medium text-zinc-500">Cập nhật thông tin lịch sử nhập hàng gia công</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase text-blue-700">SL nhập BP chính</Label>
                <Input type="number" step="0.01" min="0" placeholder="0" value={editingHistoryData.quantity_returned || ""}
                  onChange={e => setEditingHistoryData(prev => ({ ...prev, quantity_returned: e.target.value }))}
                  className="h-10 font-medium border-blue-200" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase text-amber-700">SL nhập PK/Hàng lỗi</Label>
                <Input type="number" step="0.01" min="0" placeholder="0" value={editingHistoryData.accessory_quantity_returned || ""}
                  onChange={e => setEditingHistoryData(prev => ({ ...prev, accessory_quantity_returned: e.target.value }))}
                  className="h-10 font-medium border-amber-200" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase text-zinc-500">Gross (kg)</Label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={editingHistoryData.gross_weight || ""}
                  onChange={e => {
                    const gross = parseFloat(e.target.value) || 0;
                    const pallet = parseFloat(editingHistoryData.pallet_weight) || 0;
                    setEditingHistoryData(prev => ({ ...prev, gross_weight: e.target.value, net_weight: (gross - pallet).toFixed(2) }));
                  }}
                  className="h-10 font-medium" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase text-zinc-500">Pallet (kg)</Label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={editingHistoryData.pallet_weight || ""}
                  onChange={e => {
                    const pallet = parseFloat(e.target.value) || 0;
                    const gross = parseFloat(editingHistoryData.gross_weight) || 0;
                    setEditingHistoryData(prev => ({ ...prev, pallet_weight: e.target.value, net_weight: (gross - pallet).toFixed(2) }));
                  }}
                  className="h-10 font-medium" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase text-zinc-500">Net (kg)</Label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={editingHistoryData.net_weight || ""} readOnly
                  className="h-10 bg-zinc-100/60 font-medium" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase text-zinc-500">KG thiếu / thừa</Label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={editingHistoryData.missing_weight || ""}
                  onChange={e => setEditingHistoryData(prev => ({ ...prev, missing_weight: e.target.value }))}
                  className="h-10 font-medium" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase text-zinc-500">Ghi chú</Label>
              <textarea
                placeholder="Thêm ghi chú nếu cần..."
                value={editingHistoryData.notes || ""}
                onChange={e => setEditingHistoryData(prev => ({ ...prev, notes: e.target.value }))}
                className="h-20 w-full resize-none rounded-lg border border-zinc-200 p-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 border-t border-zinc-100 pt-4">
            <Button variant="outline" onClick={() => setShowEditHistoryDialog(false)} className="border-zinc-200 font-bold text-zinc-700 hover:bg-zinc-50">
              Hủy
            </Button>
            <Button onClick={handleSaveHistory} disabled={isSavingHistory} className="bg-indigo-600 font-bold text-white hover:bg-indigo-700">
              {isSavingHistory ? "Đang lưu..." : "Lưu thay đổi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog xóa lịch sử */}
      <Dialog open={showDeleteHistoryDialog} onOpenChange={setShowDeleteHistoryDialog}>
        <DialogContent className="rounded-2xl border border-zinc-200 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-red-600">Xác nhận xóa lịch sử nhập</DialogTitle>
            <DialogDescription className="mt-2 text-sm font-medium text-zinc-600">
              Bạn có chắc chắn muốn xóa bản ghi lịch sử nhập này? Hành động này không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 border-t border-zinc-100 pt-6">
            <Button variant="outline" onClick={() => setShowDeleteHistoryDialog(false)} className="border-zinc-200 font-bold text-zinc-700 hover:bg-zinc-50">
              Hủy
            </Button>
            <Button onClick={handleDeleteHistory} disabled={isDeletingHistory} className="bg-red-600 font-bold text-white hover:bg-red-700">
              {isDeletingHistory ? "Đang xóa..." : "Xóa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Tab "Phiếu về": 2 chế độ — Nhập về gộp (worklist) và Nhập theo mã phiếu (cũ).
function InboundTab({ type, orders, products, suppliers, setActiveTab }) {
  const [mode, setMode] = useUrlState(`${type.toLowerCase()}InMode`, "single");
  const tabs = [
    { value: "single", label: "Nhập theo mã phiếu", Icon: Search },
    { value: "batch", label: "Nhập chung phiếu", Icon: ListChecks },
  ];
  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-1">
        {tabs.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-all",
              mode === value ? "bg-white text-indigo-600 shadow-sm" : "text-zinc-500 hover:text-zinc-700"
            )}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>
      {mode === "batch"
        ? <InboundWorklist orders={orders} products={products} suppliers={suppliers} setActiveTab={setActiveTab} />
        : <InboundTicketForm type={type} />}
    </div>
  );
}

// ============ NHẬP VỀ GỘP (Consolidated Inbound) ============
// Bảng worklist: gộp mọi dòng hàng còn tồn trên nhiều phiếu đi, nhập về 1 lần.
function InboundWorklist({ orders, products, suppliers, setActiveTab }) {
  const today = DateTime.now().toFormat("yyyy-MM-dd");
  const emptyFilters = { supplier_id: "", date_from: "", date_to: "", order_id: "", product_id: "", search: "" };
  const [filters, setFilters] = useState(emptyFilters);
  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState({}); // ticket_item_id -> { quantity_returned, accessory_quantity_returned }
  const [returnedAt, setReturnedAt] = useState(today);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastBatch, setLastBatch] = useState(null);
  const [slipOpen, setSlipOpen] = useState(false);
  const [printBatch, setPrintBatch] = useState(null); // batch đang xem để in (preview hoặc đã lưu)
  const [batches, setBatches] = useState([]); // lịch sử các mẻ đã nhập về (để in lại)
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState("merged"); // "solo" = phiếu riêng, "merged" = gộp chung
  const [detailId, setDetailId] = useState(null); // ticket_item_id đang mở drawer chi tiết (KG/Ghi chú)

  const setFilter = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));

  const loadPending = async () => {
    setLoading(true);
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
      const data = await outsourcingService.getPendingReturns(params);
      setRows(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Lỗi khi tải danh sách chờ nhập về");
    } finally {
      setLoading(false);
    }
  };

  const loadBatches = async () => {
    try {
      const data = await outsourcingService.getReturnBatches({ limit: 50 });
      setBatches(Array.isArray(data) ? data : []);
    } catch { /* lịch sử không chặn luồng chính */ }
  };

  useEffect(() => {
    loadPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.supplier_id, filters.date_from, filters.date_to, filters.order_id, filters.product_id, filters.search]);

  useEffect(() => {
    loadBatches();
  }, []);

  const setDraft = (id, field, value) => setDrafts(prev => {
    const cur = { ...prev[id], [field]: value };
    if (field === "gross_weight" || field === "pallet_weight") {
      const g = parseFloat(cur.gross_weight || 0);
      const p = parseFloat(cur.pallet_weight || 0);
      cur.net_weight = (cur.gross_weight || cur.pallet_weight) ? (g - p).toFixed(2) : "";
    }
    return { ...prev, [id]: cur };
  });
  const intRemaining = (v) => String(Math.round(Number(v) || 0));
  const fillRemaining = (row) => setDraft(row.ticket_item_id, "quantity_returned", intRemaining(row.remaining));
  const fillAll = () => setDrafts(prev => {
    const next = { ...prev };
    rows.forEach(r => { next[r.ticket_item_id] = { ...next[r.ticket_item_id], quantity_returned: intRemaining(r.remaining) }; });
    return next;
  });
  const clearDrafts = () => setDrafts({});

  const selectedLines = rows.map(r => {
    const d = drafts[r.ticket_item_id] || {};
    const q = parseFloat(d.quantity_returned || 0) || 0;
    const a = parseFloat(d.accessory_quantity_returned || 0) || 0;
    if (q <= 0 && a <= 0) return null;
    return { row: r, quantity_returned: q, accessory_quantity_returned: a, draft: d };
  }).filter(Boolean);

  const totalMain = selectedLines.reduce((s, l) => s + l.quantity_returned, 0);
  const totalAccessory = selectedLines.reduce((s, l) => s + l.accessory_quantity_returned, 0);
  const totalNetKg = selectedLines.reduce((s, l) => s + (parseFloat(l.draft.net_weight || 0) || 0), 0);
  const ticketCount = new Set(selectedLines.map(l => l.row.ticket_id)).size;
  const hasExtras = (d) => !!(d && (d.gross_weight || d.pallet_weight || d.missing_weight || d.notes));
  const detailRow = detailId != null ? rows.find(r => r.ticket_item_id === detailId) : null;
  const detailDraft = detailRow ? (drafts[detailRow.ticket_item_id] || {}) : {};
  const clearLine = (id) => setDrafts(prev => { const n = { ...prev }; delete n[id]; return n; });
  const openPrint = (b) => { setHistoryOpen(false); setPrintBatch(b); setSlipOpen(true); };
  const printCurrent = () => openPrint({
    returned_at: returnedAt,
    lines: selectedLines.map(l => ({ ...l.row, quantity_returned: l.quantity_returned, accessory_quantity_returned: l.accessory_quantity_returned })),
  });
  const soloBatches = batches.filter(b => (b.ticket_count || 0) <= 1);
  const mergedBatches = batches.filter(b => (b.ticket_count || 0) > 1);
  const renderBatchRow = (b, seq) => {
    const pos = [...new Set((b.lines || []).map(l => l.ticket_code).filter(Boolean))];
    const products = [...new Set((b.lines || []).map(l => l.product_name).filter(Boolean))];
    const productPreview = products.slice(0, 3).join(", ") + (products.length > 3 ? ` +${products.length - 3}` : "");
    return (
      <div key={b.batch_key} className="group flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3 transition-all hover:border-indigo-200 hover:shadow-sm">
        <div className="flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-indigo-50 leading-none text-indigo-700">
          <span className="text-base font-black tabular-nums">{b.created_at ? DateTime.fromISO(b.created_at).toFormat("HH:mm") : "--:--"}</span>
          <span className="mt-0.5 text-[9px] font-bold uppercase">{seq}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-600">{b.line_count} dòng · {b.ticket_count} phiếu</span>
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-700">Tổng về {fmtNum(b.total_main)}</span>
            {b.total_accessory > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">Σ pk/lỗi {fmtNum(b.total_accessory)}</span>}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {pos.slice(0, 4).map(po => (
              <span key={po} className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700">{po}</span>
            ))}
            {pos.length > 4 && <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-500">+{pos.length - 4} phiếu</span>}
          </div>
          <p className="mt-1 truncate text-[11px] text-zinc-400" title={products.join(", ")}>
            {productPreview || "—"}{b.creator_name ? ` · ${b.creator_name}` : ""}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => openPrint(b)} className="h-9 shrink-0 gap-1.5 font-bold text-indigo-600 hover:bg-indigo-50 group-hover:border-indigo-300">
          <Printer className="h-3.5 w-3.5" /> In lại
        </Button>
      </div>
    );
  };
  const renderBatchList = (list) => {
    if (list.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-zinc-300">
          <HistoryIcon className="h-10 w-10" />
          <p className="text-sm font-medium text-zinc-400">Chưa có mẻ nào ở mục này.</p>
        </div>
      );
    }
    // Nhóm theo ngày về (list đã sắp xếp mới nhất trước)
    const groups = [];
    const idx = new Map();
    list.forEach(b => {
      const key = b.returned_at ? DateTime.fromISO(b.returned_at).toFormat("yyyy-MM-dd") : "—";
      if (!idx.has(key)) { idx.set(key, groups.length); groups.push({ key, day: b.returned_at, items: [] }); }
      groups[idx.get(key)].items.push(b);
    });
    return (
      <div className="flex max-h-[58vh] flex-col gap-4 overflow-y-auto p-1">
        {groups.map(g => (
          <div key={g.key} className="flex flex-col gap-2">
            <div className="sticky top-0 z-10 flex items-center gap-2 bg-zinc-50/95 py-1 backdrop-blur">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              <span className="text-xs font-black uppercase tracking-wide text-zinc-600">
                {g.day ? DateTime.fromISO(g.day).toFormat("dd/MM/yyyy") : "—"}
              </span>
              <span className="rounded-full bg-zinc-200/70 px-2 py-0.5 text-[10px] font-black text-zinc-600">{g.items.length} mẻ</span>
              <div className="h-px flex-1 bg-zinc-200" />
            </div>
            {g.items.map((b, i) => renderBatchRow(b, g.items.length - i))}
          </div>
        ))}
      </div>
    );
  };

  const save = async () => {
    if (selectedLines.length === 0) { toast.warning("Chưa nhập SL về cho dòng nào"); return; }
    setSaving(true);
    try {
      const lines = selectedLines.map(l => ({
        ticket_item_id: l.row.ticket_item_id,
        quantity_returned: l.quantity_returned,
        accessory_quantity_returned: l.accessory_quantity_returned,
        gross_weight: l.draft.gross_weight || null,
        pallet_weight: l.draft.pallet_weight || null,
        net_weight: l.draft.net_weight || null,
        missing_weight: l.draft.missing_weight || null,
        notes: l.draft.notes || null,
      }));
      await outsourcingService.addReturnBatch({ returned_at: returnedAt, lines });
      toast.success(`Đã nhập về ${lines.length} dòng từ ${new Set(selectedLines.map(l => l.row.ticket_id)).size} phiếu`);
      setLastBatch({
        returned_at: returnedAt,
        lines: selectedLines.map(l => ({ ...l.row, quantity_returned: l.quantity_returned, accessory_quantity_returned: l.accessory_quantity_returned })),
      });
      setDrafts({});
      loadPending();
      loadBatches();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Lỗi khi lưu nhập về");
    } finally {
      setSaving(false);
    }
  };

  const goPackaging = () => {
    if (!lastBatch) return;
    const map = new Map();
    lastBatch.lines.forEach(l => {
      if (!(l.quantity_returned > 0)) return;
      const key = `${l.order_id}__${l.product_id}`;
      const cur = map.get(key) || {
        order_id: l.order_id, product_id: l.product_id,
        order_code: l.order_code, order_name: l.order_name, product_name: l.product_name,
        quantity_out: 0,
      };
      cur.quantity_out += l.quantity_returned;
      map.set(key, cur);
    });
    const prefill = Array.from(map.values());
    if (prefill.length === 0) { toast.warning("Không có SL BP chính để đóng gói"); return; }
    try { sessionStorage.setItem("outsourcing_packaging_prefill", JSON.stringify(prefill)); } catch { /* ignore */ }
    setActiveTab?.("packaging");
    toast.info("Đã nạp SL sang tab Đóng gói — mở 'SL Đóng gói' để kiểm tra & lưu");
  };

  const th = "px-2 py-2 text-[10px] font-black uppercase tracking-wider text-zinc-500 whitespace-nowrap";
  const td = "px-2 py-1.5 text-xs text-zinc-700 whitespace-nowrap";

  return (
    <div className="space-y-5">
      {/* Thanh lọc */}
      <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-zinc-500">
          <Filter className="h-4 w-4" /> Bộ lọc lô chờ về
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-1">
            <Label className="text-[10px] font-bold uppercase text-zinc-500">Nhà cung cấp</Label>
            <SupplierSelect value={filters.supplier_id} onChange={v => setFilter("supplier_id", v)} suppliers={suppliers} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] font-bold uppercase text-zinc-500">Từ ngày (xuất)</Label>
            <PremiumDatePicker date={filters.date_from} onSelect={d => setFilter("date_from", d)} placeholder="Từ ngày" />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] font-bold uppercase text-zinc-500">Đến ngày (xuất)</Label>
            <PremiumDatePicker date={filters.date_to} onSelect={d => setFilter("date_to", d)} placeholder="Đến ngày" />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] font-bold uppercase text-zinc-500">Đơn hàng</Label>
            <OrderSelect value={filters.order_id} onChange={v => setFilter("order_id", v)} orders={orders} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] font-bold uppercase text-zinc-500">Mã hàng</Label>
            <ProductSelect value={filters.product_id} onChange={v => setFilter("product_id", v)} products={products} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] font-bold uppercase text-zinc-500">Tìm (mã phiếu/đơn/hàng)</Label>
            <Input value={filters.search} onChange={e => setFilter("search", e.target.value)} placeholder="Nhập để tìm…" className="h-10" />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button type="button" variant="ghost" onClick={() => setFilters(emptyFilters)} className="h-8 gap-1.5 text-xs font-bold text-zinc-500 hover:text-red-600">
            <RotateCcw className="h-3.5 w-3.5" /> Xóa lọc
          </Button>
          <span className="text-xs font-bold text-zinc-400">{loading ? "Đang tải…" : `${rows.length} dòng còn tồn`}</span>
        </div>
      </div>

      {/* Thanh công cụ nhập về */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <Label className="text-[10px] font-bold uppercase text-zinc-500">Ngày về</Label>
          <PremiumDatePicker date={returnedAt} onSelect={d => setReturnedAt(d || today)} placeholder="Ngày về" />
        </div>
        <div className="h-6 w-px bg-zinc-200" />
        <Button type="button" variant="outline" onClick={fillAll} disabled={rows.length === 0} className="h-10 gap-1.5 font-bold">
          <ListChecks className="h-4 w-4" /> Tự động điền tất cả
        </Button>
        {Object.keys(drafts).length > 0 && (
          <Button type="button" variant="ghost" onClick={clearDrafts} className="h-10 gap-1.5 font-bold text-zinc-500 hover:text-red-600">
            <X className="h-4 w-4" /> Bỏ nhập
          </Button>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs font-bold text-zinc-400">{rows.length} dòng còn tồn</span>
          <Button type="button" variant="outline" onClick={() => setHistoryOpen(true)} className="h-10 gap-1.5 font-bold">
            <HistoryIcon className="h-4 w-4" /> Lịch sử nhập về
          </Button>
        </div>
      </div>

      {/* Bảng worklist */}
      <div className="overflow-x-auto rounded-2xl border border-zinc-200">
        <table className="w-full border-collapse">
          <thead className="bg-zinc-50">
            <tr className="border-b border-zinc-200 text-left">
              <th className={th}>Phiếu đi</th>
              <th className={th}>Ngày</th>
              <th className={th}>NCC</th>
              <th className={th}>Đơn</th>
              <th className={th}>Mã hàng</th>
              <th className={th}>Loại</th>
              <th className={cn(th, "text-right")}>Đã xuất</th>
              <th className={cn(th, "text-right")}>Đã về</th>
              <th className={cn(th, "text-right")}>Còn lại</th>
              <th className={cn(th, "text-right")}>SL về</th>
              <th className={cn(th, "text-right")}>PK/lỗi</th>
              <th className={cn(th, "text-center")}>Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && !loading && (
              <tr><td colSpan={12} className="px-4 py-10 text-center text-sm font-bold text-zinc-400">Không có lô nào chờ về</td></tr>
            )}
            {rows.map(r => {
              const d = drafts[r.ticket_item_id] || {};
              const over = parseFloat(d.quantity_returned || 0) > parseFloat(r.remaining);
              const hasDraft = !!(d.quantity_returned || d.accessory_quantity_returned || hasExtras(d));
              const extras = hasExtras(d);
              return (
                <tr
                  key={r.ticket_item_id}
                  className={cn("border-b border-zinc-100 transition-colors", hasDraft ? "bg-indigo-50/50" : "hover:bg-indigo-50/30")}
                >
                  <td className={cn(td, "font-bold text-indigo-700")}>{r.ticket_code}</td>
                  <td className={td}>{r.dispatch_date ? DateTime.fromISO(r.dispatch_date).toFormat("dd/MM/yyyy") : "—"}</td>
                  <td className={td}>{r.supplier_name || "—"}</td>
                  <td className={td}>{[r.order_code, r.order_name].filter(Boolean).join(" - ") || "—"}</td>
                  <td className={cn(td, "font-semibold text-zinc-900")}>{r.product_name}</td>
                  <td className={td}>{r.processing_type || "—"}</td>
                  <td className={cn(td, "text-right tabular-nums")}>{Number(r.quantity_out)}</td>
                  <td className={cn(td, "text-right tabular-nums text-indigo-600")}>{Number(r.total_returned)}</td>
                  <td className={cn(td, "text-right font-black tabular-nums text-orange-600")}>{Number(r.remaining)}</td>
                  <td className={cn(td, "text-right")}>
                    <div className="flex items-center justify-end gap-1">
                      <Input
                        type="number" min="0" step="1" placeholder="0"
                        value={d.quantity_returned || ""}
                        onChange={e => setDraft(r.ticket_item_id, "quantity_returned", e.target.value.replace(/[.,].*$/, ""))}
                        className={cn("h-9 w-20 text-right font-bold", over && "border-red-400 text-red-600")}
                      />
                      <Button type="button" variant="ghost" size="sm" onClick={() => fillRemaining(r)} title="Điền tự động" className="h-9 px-2 text-[10px] font-bold text-indigo-600 hover:bg-indigo-100">
                        Tự động
                      </Button>
                    </div>
                  </td>
                  <td className={cn(td, "text-right")}>
                    <Input
                      type="number" min="0" step="0.01" placeholder="0"
                      value={d.accessory_quantity_returned || ""}
                      onChange={e => setDraft(r.ticket_item_id, "accessory_quantity_returned", e.target.value)}
                      className="h-9 w-20 text-right font-bold border-amber-200"
                    />
                  </td>
                  <td className={cn(td, "text-center")}>
                    <Button
                      type="button" variant="outline" size="icon"
                      onClick={() => setDetailId(r.ticket_item_id)}
                      title="Nhập KG / Ghi chú"
                      className={cn("relative h-9 w-9", extras ? "border-indigo-300 text-indigo-700" : "text-zinc-500")}
                    >
                      <Edit className="h-4 w-4" />
                      {extras && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-500" />}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Thanh lưu dính đáy — chỉ hiện khi đã nhập ≥ 1 dòng */}
      {selectedLines.length > 0 && (
        <div className="sticky bottom-3 z-30 rounded-2xl border border-indigo-200 bg-white/95 p-3 shadow-xl ring-1 ring-black/5 backdrop-blur">
          <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-2">
            <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-700">
              <PackageCheck className="h-4 w-4" /> Sẽ lưu {selectedLines.length} dòng
              <span className="font-bold text-zinc-400">· Ngày về {DateTime.fromISO(returnedAt).toFormat("dd/MM/yyyy")}</span>
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={clearDrafts} className="h-7 gap-1 text-[11px] font-bold text-zinc-400 hover:text-red-600">
              <X className="h-3.5 w-3.5" /> Bỏ tất cả
            </Button>
          </div>

          <div className="max-h-44 overflow-y-auto py-2">
            <div className="flex flex-col gap-1.5">
              {selectedLines.map(l => (
                <div key={l.row.ticket_item_id} className="flex items-center gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs">
                  <span className="font-bold text-indigo-700">{l.row.ticket_code}</span>
                  <span className="font-semibold text-zinc-900">{l.row.product_name}</span>
                  {l.quantity_returned > 0 && <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-bold text-indigo-700">về {l.quantity_returned}</span>}
                  {l.accessory_quantity_returned > 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-700">pk/lỗi {l.accessory_quantity_returned}</span>}
                  {hasExtras(l.draft) && <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-700">KG {l.draft.net_weight || "—"}</span>}
                  {parseFloat(l.quantity_returned) > parseFloat(l.row.remaining) && <span className="font-bold text-red-600">vượt còn lại ({Number(l.row.remaining)})</span>}
                  <button type="button" onClick={() => clearLine(l.row.ticket_item_id)} title="Bỏ dòng này" className="ml-auto rounded p-0.5 text-zinc-400 hover:bg-red-50 hover:text-red-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-2">
            <span className="text-xs font-bold text-zinc-600">
              <b className="text-zinc-900">{selectedLines.length}</b> dòng · <b className="text-zinc-900">{ticketCount}</b> phiếu · Tổng về <b className="text-indigo-600">{fmtNum(totalMain)}</b> · Tổng PK/lỗi <b className="text-amber-600">{fmtNum(totalAccessory)}</b> · Tổng KG <b className="text-emerald-600">{fmtNum(totalNetKg)}</b>
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={printCurrent} className="h-11 gap-2 font-bold">
                <Printer className="h-4 w-4" /> In phiếu nhập kho về
              </Button>
              <Button type="button" onClick={save} disabled={saving} className="h-11 gap-2 bg-indigo-600 px-6 font-black text-white hover:bg-indigo-700">
                <PackageCheck className="h-4 w-4" /> {saving ? "Đang lưu…" : "Lưu nhập về"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer chi tiết KG / Ghi chú cho 1 dòng */}
      <Sheet open={detailId != null} onOpenChange={(o) => { if (!o) setDetailId(null); }}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          {detailRow && (() => {
            const over = parseFloat(detailDraft.quantity_returned || 0) > parseFloat(detailRow.remaining);
            const id = detailRow.ticket_item_id;
            const fieldLabel = "text-[10px] font-bold uppercase tracking-wide text-zinc-500";
            return (
              <>
                <SheetHeader className="border-b border-zinc-100">
                  <SheetTitle className="flex items-center gap-2">
                    <span className="font-bold text-indigo-700">{detailRow.ticket_code}</span>
                    <span className="text-zinc-400">·</span>
                    <span>{detailRow.product_name}</span>
                  </SheetTitle>
                  <SheetDescription>
                    {[detailRow.order_code, detailRow.order_name].filter(Boolean).join(" - ") || "—"} · {detailRow.supplier_name || "—"}
                  </SheetDescription>
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-bold text-zinc-600">Đã xuất {Number(detailRow.quantity_out)}</span>
                    <span className="rounded-full bg-orange-100 px-2.5 py-1 font-bold text-orange-700">Còn lại {Number(detailRow.remaining)}</span>
                  </div>
                </SheetHeader>

                <div className="flex flex-col gap-4 px-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className={fieldLabel}>SL về</Label>
                      <div className="flex items-center gap-1.5">
                        <Input type="number" min="0" step="1" placeholder="0"
                          value={detailDraft.quantity_returned || ""}
                          onChange={e => setDraft(id, "quantity_returned", e.target.value.replace(/[.,].*$/, ""))}
                          className={cn("h-10 text-right font-bold", over && "border-red-400 text-red-600")} />
                        <Button type="button" variant="outline" size="sm" onClick={() => fillRemaining(detailRow)} className="h-10 whitespace-nowrap px-2 text-[11px] font-bold text-indigo-600">
                          = còn lại
                        </Button>
                      </div>
                      {over && <p className="text-[10px] font-bold text-red-600">Vượt còn lại ({Number(detailRow.remaining)})</p>}
                    </div>
                    <div className="space-y-1">
                      <Label className={fieldLabel}>PK / Lỗi</Label>
                      <Input type="number" min="0" step="0.01" placeholder="0"
                        value={detailDraft.accessory_quantity_returned || ""}
                        onChange={e => setDraft(id, "accessory_quantity_returned", e.target.value)}
                        className="h-10 text-right font-bold border-amber-200" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-zinc-50 p-3">
                    <div className="space-y-1">
                      <Label className={fieldLabel}>Gross (kg)</Label>
                      <Input type="number" step="0.01" placeholder="0.00" value={detailDraft.gross_weight || ""} onChange={e => setDraft(id, "gross_weight", e.target.value)} className="h-10" />
                    </div>
                    <div className="space-y-1">
                      <Label className={fieldLabel}>Pallet (kg)</Label>
                      <Input type="number" step="0.01" placeholder="0.00" value={detailDraft.pallet_weight || ""} onChange={e => setDraft(id, "pallet_weight", e.target.value)} className="h-10" />
                    </div>
                    <div className="space-y-1">
                      <Label className={fieldLabel}>Net (kg)</Label>
                      <Input type="number" readOnly value={detailDraft.net_weight || ""} placeholder="0.00" className="h-10 bg-zinc-100 font-bold" />
                    </div>
                    <div className="space-y-1">
                      <Label className={fieldLabel}>KG thiếu/thừa</Label>
                      <Input type="number" step="0.01" placeholder="0.00" value={detailDraft.missing_weight || ""} onChange={e => setDraft(id, "missing_weight", e.target.value)} className="h-10" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className={fieldLabel}>Ghi chú</Label>
                    <Textarea rows={3} placeholder="Ghi chú…" value={detailDraft.notes || ""} onChange={e => setDraft(id, "notes", e.target.value)} />
                  </div>
                </div>

                <SheetFooter>
                  {hasExtras(detailDraft) && (
                    <Button type="button" variant="ghost" onClick={() => { ["gross_weight","pallet_weight","net_weight","missing_weight","notes"].forEach(k => setDraft(id, k, "")); }} className="gap-1.5 font-bold text-zinc-500 hover:text-red-600">
                      <RotateCcw className="h-4 w-4" /> Xóa KG/ghi chú
                    </Button>
                  )}
                  <Button type="button" onClick={() => setDetailId(null)} className="gap-2 bg-indigo-600 font-bold text-white hover:bg-indigo-700">
                    <Check className="h-4 w-4" /> Xong
                  </Button>
                </SheetFooter>
              </>
            );
          })()}
        </SheetContent>
      </Sheet>

      {/* Sau khi lưu: in phiếu gộp + tạo đóng gói */}
      {lastBatch && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
            <CheckCircle2 className="h-5 w-5" /> Đã nhập về {lastBatch.lines.length} dòng ngày {DateTime.fromFormat(lastBatch.returned_at, "yyyy-MM-dd").toFormat("dd/MM/yyyy")}.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={() => openPrint(lastBatch)} className="h-10 gap-2 font-bold">
              <Printer className="h-4 w-4" /> In phiếu nhập kho về
            </Button>
            <Button type="button" onClick={goPackaging} className="h-10 gap-2 bg-amber-500 font-bold text-white hover:bg-amber-600">
              <Package className="h-4 w-4" /> Tạo phiếu đóng gói
            </Button>
          </div>
        </div>
      )}

      {/* Lịch sử nhập về — modal, in lại mẻ đã lưu */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[88vh] w-[95vw] max-w-3xl gap-0 overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 p-0 shadow-2xl">
          <div className="flex items-center gap-3 border-b border-zinc-200 bg-white px-5 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <HistoryIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-lg font-black text-zinc-900">Lịch sử nhập về</DialogTitle>
              <DialogDescription className="text-xs text-zinc-500">{batches.length} phiếu gần nhất · bấm “In lại” để in phiếu nhập kho về.</DialogDescription>
            </div>
          </div>

          <div className="px-5 pt-4">
            <div className="flex gap-1 rounded-xl bg-zinc-200/60 p-1">
              {[
                { key: "merged", label: "Phiếu gộp chung", count: mergedBatches.length },
                { key: "solo", label: "Phiếu riêng", count: soloBatches.length },
              ].map(t => {
                const active = historyTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setHistoryTab(t.key)}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition-all",
                      active ? "bg-white text-indigo-600 shadow-sm ring-1 ring-black/5" : "text-zinc-500 hover:text-zinc-800"
                    )}
                  >
                    {t.label}
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-black", active ? "bg-indigo-100 text-indigo-700" : "bg-zinc-300/70 text-zinc-600")}>{t.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-4 pb-4 pt-3">
            {renderBatchList(historyTab === "merged" ? mergedBatches : soloBatches)}
          </div>
        </DialogContent>
      </Dialog>

      <InboundBatchSlipDialog open={slipOpen} onOpenChange={setSlipOpen} batch={printBatch} />
    </div>
  );
}

function InboundBatchSlipSheet({ batch }) {
  const parseDay = (v) => {
    if (!v) return DateTime.now();
    const ymd = DateTime.fromFormat(v, "yyyy-MM-dd");
    return ymd.isValid ? ymd : DateTime.fromISO(v);
  };
  const day = parseDay(batch?.returned_at);
  const cell = "border border-black px-1.5 py-1";
  const batchLines = batch?.lines || [];
  const lines = batchLines.flatMap(l => {
    const out = [];
    const order = [l.order_code, l.order_name].filter(Boolean).join(" - ");
    if (parseFloat(l.quantity_returned) > 0) out.push({ po: l.ticket_code, order, name: l.product_name, qty: parseFloat(l.quantity_returned) });
    if (parseFloat(l.accessory_quantity_returned) > 0) out.push({ po: l.ticket_code, order, name: `${l.product_name} (PK/Lỗi)`, qty: parseFloat(l.accessory_quantity_returned) });
    return out;
  });
  const suppliers = [...new Set(batchLines.map(l => l.supplier_name).filter(Boolean))];
  const supplierLabel = suppliers.join(", ") || "—";
  const pos = [...new Set(batchLines.map(l => l.ticket_code).filter(Boolean))];
  const rowCount = Math.max(SLIP_MIN_ROWS, lines.length);
  return (
    <div className="bg-white text-black text-[12px] leading-snug" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
      <div className="flex justify-between gap-6">
        <div>
          <p className="font-bold">Công ty CP gia công cơ khí Prosimex</p>
          <p>22B, Nguyễn Thị Chiên, ấp Cây Sộp, Tân An Hội, Củ Chi, TP.HCM</p>
          <p>MST: 0318979193</p>
        </div>
        <div className="text-right text-[10px] italic">
          <p>Mẫu số 02 - VT</p>
          <p>Ban hành theo QĐ số 15/2006/QĐ-BTC</p>
          <p>ngày 20/03/2006 của BT BTC</p>
        </div>
      </div>

      <p className="mt-4 text-center text-base font-bold uppercase">Phiếu nhập hàng mạ, sơn về</p>
      <p className="text-center italic">Ngày {day.toFormat("dd")} / {day.toFormat("MM")} / {day.toFormat("yyyy")}</p>

      <div className="mt-4 space-y-0.5">
        <p>Người xuất hàng: {supplierLabel}</p>
        <p>Bộ phận: KHO TỔNG</p>
        <p>Lý do xuất kho: Nhập kho Cty PROSIMEX</p>
        <p>Nhập kho tại: 22B Nguyễn Thị Chiên, ấp Cây Sộp, Tân An Hội, Củ Chi, TP.HCM</p>
        <p className="font-bold">PO: {pos.join(", ") || "—"}</p>
      </div>

      <table className="mt-3 w-full border-collapse text-[11px]">
        <thead>
          <tr>
            {["STT", "ĐƠN HÀNG VÀ PO", "TÊN HÀNG", "ĐVT", "SỐ LƯỢNG", "SỐ PCS"].map(h => (
              <th key={h} className={cn(cell, "text-center font-bold")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }, (_, i) => {
            const r = lines[i];
            return (
              <tr key={i} className="h-6">
                <td className={cn(cell, "text-center")}>{i + 1}</td>
                <td className={cell}>
                  {r && (
                    <>
                      <span>{r.order}</span>
                      {r.order && <br />}
                      <span>PO: {r.po}</span>
                    </>
                  )}
                </td>
                <td className={cell}>{r?.name || ""}</td>
                <td className={cn(cell, "text-center")}>{r ? "cái" : ""}</td>
                <td className={cn(cell, "text-right")}>{r ? fmtSlipNum(r.qty, 0) : ""}</td>
                <td className={cell}></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-6 flex justify-between text-center font-bold">
        <div className="w-1/3"><p>Thủ kho</p><div className="h-20" /></div>
        <div className="w-1/3"><p>Người nhận hàng</p><div className="h-20" /></div>
      </div>
    </div>
  );
}

function InboundBatchSlipDialog({ open, onOpenChange, batch }) {
  return (
    <>
      <style>{`
        @media print {
          body > * { display: none !important; }
          body > #inbound-batch-slip-print { display: block !important; }
          @page { size: A4; margin: 12mm; }
        }
      `}</style>
      {batch && createPortal(
        <div id="inbound-batch-slip-print" className="hidden">
          <InboundBatchSlipSheet batch={batch} />
        </div>,
        document.body
      )}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[90vw] max-w-[90vw] max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-zinc-900">Phiếu nhập kho về</DialogTitle>
          </DialogHeader>
          <div className="rounded-xl border border-zinc-200 p-6">
            {batch && <InboundBatchSlipSheet batch={batch} />}
          </div>
          <DialogFooter className="gap-2 pt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-lg border-zinc-200 font-bold text-zinc-700 hover:bg-zinc-50">Đóng</Button>
            <Button onClick={() => window.print()} className="gap-2 rounded-lg bg-indigo-600 font-bold text-white hover:bg-indigo-700">
              <Printer className="h-4 w-4" /> In phiếu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function mapTicketItemForEdit(item) {
  return {
    localKey: item.id,
    id: item.id,
    isNew: false,
    order_id: item.order_id ? String(item.order_id) : "",
    product_id: item.product_id ? String(item.product_id) : "",
    order_quantity: item.order_quantity ?? "",
    processing_type: item.processing_type ?? "",
    quantity_out: item.quantity_out ?? "",
    accessory_quantity: item.accessory_quantity ?? "",
    gross_weight: item.gross_weight ?? "",
    pallet_weight: item.pallet_weight ?? "",
    net_weight: item.net_weight ?? "",
    notes: item.notes ?? "",
    packing_specification: item.packing_specification ?? "",
    package_count: item.package_count ?? "",
    unit_net_weight: item.unit_net_weight ?? "",
    total_returned: parseFloat(item.total_returned || 0),
  };
}

function EditOutsourcingTicketDialog({ open, onOpenChange, ticketCode, type, orders, products, suppliers, onSaved }) {
  const [ticket, setTicket] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [remainingQuantities, setRemainingQuantities] = useState({});

  const ticketType = ticket?.type || type;

  const fetchRemainingQuantity = async (localKey, orderId, productId) => {
    if (!orderId || !productId) {
      setRemainingQuantities(prev => ({ ...prev, [localKey]: null }));
      return;
    }
    try {
      const res = await outsourcingService.getRemainingQuantity(orderId, productId, ticketType);
      setRemainingQuantities(prev => ({ ...prev, [localKey]: res.remaining }));
    } catch {
      setRemainingQuantities(prev => ({ ...prev, [localKey]: null }));
    }
  };

  useEffect(() => {
    if (!open || !ticketCode) {
      setTicket(null);
      setItems([]);
      setRemainingQuantities({});
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await outsourcingService.getByCode(ticketCode);
        if (cancelled) return;
        const t = res.ticket;
        setTicket({
          ...t,
          supplier_id: t.supplier_id ? String(t.supplier_id) : "",
          dispatch_date: t.dispatch_date ? DateTime.fromISO(t.dispatch_date).toFormat("yyyy-MM-dd") : "",
          expected_return_date: t.expected_return_date ? DateTime.fromISO(t.expected_return_date).toFormat("yyyy-MM-dd") : "",
        });
        const mappedItems = (t.items || []).map(mapTicketItemForEdit);
        setItems(mappedItems);
        mappedItems.forEach(item => {
          if (item.order_id && item.product_id) {
            fetchRemainingQuantity(item.localKey, item.order_id, item.product_id);
          }
        });
      } catch {
        if (!cancelled) toast.error("Không tải được chi tiết phiếu");
        onOpenChange(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, ticketCode, onOpenChange]);

  const handleItemChange = (localKey, field, value) => {
    setItems(prev => prev.map(item => {
      if (item.localKey !== localKey) return item;
      const newItem = { ...item, [field]: value };
      if (field === "gross_weight" || field === "pallet_weight") {
        const g = parseFloat(newItem.gross_weight || 0);
        const p = parseFloat(newItem.pallet_weight || 0);
        newItem.net_weight = (g - p).toFixed(2);
      }
      if (field === 'quantity_out' && value) {
        newItem.accessory_quantity = "";
      }
      if (field === 'accessory_quantity' && value) {
        newItem.quantity_out = "";
      }
      return newItem;
    }));
  };

  const addItem = () => {
    const newLocalKey = `new-${Date.now()}`;
    setItems(prev => [...prev, {
      localKey: newLocalKey,
      id: null,
      isNew: true,
      order_id: "",
      product_id: "",
      order_quantity: "",
      processing_type: "",
      quantity_out: "",
      accessory_quantity: "",
      gross_weight: "",
      pallet_weight: "",
      net_weight: "",
      notes: "",
      packing_specification: "",
      package_count: "",
      unit_net_weight: "",
      total_returned: 0,
    }]);
    setRemainingQuantities(prev => ({ ...prev, [newLocalKey]: null }));
  };

  const removeItem = (localKey) => {
    const item = items.find(i => i.localKey === localKey);
    if (item?.total_returned > 0) {
      toast.error(`Không thể xóa dòng đã có ${item.total_returned} hàng nhập về`);
      return;
    }
    if (items.length > 1) {
      setItems(prev => prev.filter(i => i.localKey !== localKey));
    }
  };

  const handleSave = async () => {
    if (!ticket) return;
    if (ticketType !== "PACKAGING" && !ticket.supplier_id) {
      toast.error("Vui lòng chọn Nhà cung cấp");
      return;
    }
    const invalidItem = items.find(i => !i.order_id || !i.product_id || (ticketType !== "PACKAGING" && !i.quantity_out && !i.accessory_quantity));
    if (invalidItem) {
      toast.error("Vui lòng điền Đơn hàng, Mã hàng" + (ticketType !== "PACKAGING" ? " và SL Xuất (BP chính hoặc Phụ kiện)" : "") + " cho tất cả các phần!");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        supplier_id: ticketType === "PACKAGING" ? null : ticket.supplier_id,
        type: ticket.type,
        status: ticket.status,
        dispatch_date: ticket.dispatch_date && ticketType !== "PACKAGING"
          ? DateTime.fromFormat(ticket.dispatch_date, "yyyy-MM-dd").toISO()
          : null,
        expected_return_date: ticket.expected_return_date && ticketType !== "PACKAGING"
          ? DateTime.fromFormat(ticket.expected_return_date, "yyyy-MM-dd").toISO()
          : null,
        items: items.map(i => {
          const row = {
            order_id: i.order_id,
            product_id: i.product_id,
            order_quantity: i.order_quantity || 0,
            processing_type: i.processing_type || null,
            quantity_out: i.quantity_out || 0,
            accessory_quantity: i.accessory_quantity || 0,
            gross_weight: i.gross_weight || null,
            pallet_weight: i.pallet_weight || null,
            net_weight: i.net_weight || null,
            notes: i.notes || null,
            packing_specification: i.packing_specification || null,
            package_count: i.package_count || null,
            unit_net_weight: i.unit_net_weight || null,
          };
          if (!i.isNew && i.id) row.id = i.id;
          return row;
        }),
      };
      await outsourcingService.update(ticket.id, payload);
      toast.success("Cập nhật phiếu gia công thành công!");
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Lỗi khi cập nhật phiếu gia công");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-6xl max-h-[90vh] overflow-y-auto bg-white border border-zinc-200 rounded-2xl shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-black text-slate-800">Chỉnh sửa phiếu gia công</DialogTitle>
          <DialogDescription className="text-xs font-medium text-zinc-500">
            {ticketCode ? `Cập nhật thông tin phiếu: ${ticketCode}` : "Đang tải..."}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="py-8 text-center text-sm font-medium text-zinc-500">Đang tải dữ liệu phiếu...</p>
        ) : ticket && (
          <div className="space-y-6 py-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold text-zinc-500 uppercase">Loại</Label>
                <Select value={ticket.type} onValueChange={v => setTicket({ ...ticket, type: v })}>
                  <SelectTrigger className="h-11 font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PLATING">Xi mạ - Sơn</SelectItem>
                    <SelectItem value="PACKAGING">Đóng gói</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold text-zinc-500 uppercase">Trạng thái</Label>
                <Select value={ticket.status || "PENDING"} onValueChange={v => setTicket({ ...ticket, status: v })}>
                  <SelectTrigger className="h-11 font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PENDING">Đang chờ</SelectItem>
                    <SelectItem value="PARTIAL">Một phần</SelectItem>
                    <SelectItem value="COMPLETED">Hoàn thành</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {ticketType !== "PACKAGING" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-zinc-500 uppercase">Nhà cung cấp</Label>
                  <SupplierSelect
                    value={ticket.supplier_id}
                    onChange={v => setTicket({ ...ticket, supplier_id: v })}
                    suppliers={suppliers}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-zinc-500 uppercase">Ngày xuất đi</Label>
                  <PremiumDatePicker
                    date={ticket.dispatch_date}
                    onSelect={d => setTicket({ ...ticket, dispatch_date: d })}
                    placeholder="Chọn ngày"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-zinc-500 uppercase">Ngày dự kiến về</Label>
                  <PremiumDatePicker
                    date={ticket.expected_return_date}
                    onSelect={d => setTicket({ ...ticket, expected_return_date: d })}
                    placeholder="Chọn ngày"
                  />
                </div>
              </div>
            )}

            <div className="space-y-4 pt-2 border-t border-zinc-100">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                  <Package className="w-5 h-5 text-indigo-600" />
                  Danh sách hàng hóa
                </Label>
                <Button type="button" onClick={addItem} variant="outline" size="sm" className="gap-2 text-indigo-600 border-indigo-200 hover:bg-indigo-50 font-bold">
                  <Plus className="w-4 h-4" />
                  Thêm phần
                </Button>
              </div>

              {items.map((item, index) => (
                <div key={item.localKey} className="relative p-5 bg-zinc-50/80 border border-zinc-200 rounded-2xl">
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.localKey)}
                      className="absolute top-4 right-4 text-zinc-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
                  <h4 className="text-xs font-bold text-zinc-500 mb-4 uppercase tracking-widest">
                    Phần {index + 1}
                    {item.total_returned > 0 && (
                      <span className="ml-2 text-amber-600 normal-case">(đã nhập về: {item.total_returned})</span>
                    )}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="space-y-1.5 lg:col-span-1">
                      <Label className="text-[10px] font-bold text-zinc-500 uppercase">Đơn hàng *</Label>
                      <OrderSelect
                        value={item.order_id}
                        onChange={v => {
                          handleItemChange(item.localKey, "order_id", v);
                          const selectedOrder = orders.find(o => String(o.id) === String(v));
                          if (selectedOrder?.products && item.product_id) {
                            const matchedProduct = selectedOrder.products.find(p => String(p.id) === String(item.product_id));
                            if (matchedProduct?.quantity) {
                              handleItemChange(item.localKey, "order_quantity", parseFloat(matchedProduct.quantity));
                            }
                          }
                          fetchRemainingQuantity(item.localKey, v, item.product_id);
                        }}
                        orders={orders}
                      />
                    </div>
                    <div className="space-y-1.5 lg:col-span-1">
                      <Label className="text-[10px] font-bold text-zinc-500 uppercase">Mã hàng *</Label>
                      <ProductSelect
                        value={item.product_id}
                        onChange={v => {
                          handleItemChange(item.localKey, "product_id", v);
                          if (item.order_id) {
                            const selectedOrder = orders.find(o => String(o.id) === String(item.order_id));
                            const matchedProduct = selectedOrder?.products?.find(p => String(p.id) === String(v));
                            if (matchedProduct?.quantity) {
                              handleItemChange(item.localKey, "order_quantity", parseFloat(matchedProduct.quantity));
                            }
                          }
                          fetchRemainingQuantity(item.localKey, item.order_id, v);
                        }}
                        products={item.order_id ? (orders.find(o => String(o.id) === String(item.order_id))?.products || []) : products}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-bold text-zinc-500 uppercase">SL Order</Label>
                      <Input type="number" placeholder="0" className="h-11 font-medium bg-white" value={item.order_quantity} onChange={e => handleItemChange(item.localKey, "order_quantity", e.target.value)} />
                    </div>
                    {item.order_id && item.product_id && remainingQuantities[item.localKey] != null && (
                      <div className={cn(
                        "space-y-1.5 p-2 rounded-lg border",
                        remainingQuantities[item.localKey] > 0
                          ? "bg-orange-50/50 border-orange-200"
                          : "bg-emerald-50/50 border-emerald-200"
                      )}>
                        <Label className={cn(
                          "text-[10px] font-bold uppercase",
                          remainingQuantities[item.localKey] > 0 ? "text-orange-700" : "text-emerald-700"
                        )}>
                          SL Còn thiếu
                        </Label>
                        <Input
                          type="number"
                          readOnly
                          className={cn(
                            "h-9 font-black",
                            remainingQuantities[item.localKey] > 0 ? "text-orange-900 border-orange-200" : "text-emerald-900 border-emerald-200"
                          )}
                          value={remainingQuantities[item.localKey]}
                        />
                      </div>
                    )}
                    {ticketType === "PACKAGING" && (
                      <div className="space-y-1.5 bg-zinc-100/30 p-2 rounded-lg border border-zinc-200/50">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">Quy cách đóng thùng</Label>
                        <Input
                          placeholder="VD: 24 cái/thùng"
                          className="h-9 font-bold bg-white"
                          value={item.packing_specification || ""}
                          onChange={e => handleItemChange(item.localKey, "packing_specification", e.target.value)}
                        />
                      </div>
                    )}
                    {ticketType !== "PACKAGING" && (
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">Loại hình</Label>
                        <select
                          className="h-11 font-medium w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                          value={item.processing_type}
                          onChange={e => handleItemChange(item.localKey, "processing_type", e.target.value)}
                        >
                          <option value="">Chọn loại</option>
                          <option value="Xi">Xi</option>
                          <option value="Mạ">Mạ</option>
                          <option value="Sơn">Sơn</option>
                          <option value="Ly tâm">Ly tâm</option>
                        </select>
                      </div>
                    )}
                    {ticketType === "PACKAGING" ? (
                      <div className={cn(
                        "space-y-1.5 p-2 rounded-lg border",
                        "bg-emerald-50/50 border-emerald-100"
                      )}>
                        <Label className={cn("text-[10px] font-bold uppercase", "text-emerald-700")}>
                          {'SL Đóng gói *'}
                        </Label>
                        <Input
                          type="number"
                          placeholder="0"
                      min="0"
                      className={cn("h-10 font-bold", "text-emerald-900 border-emerald-200")}
                          value={item.quantity_out}
                          onChange={e => handleItemChange(item.localKey, "quantity_out", e.target.value)}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5 lg:col-span-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1 p-2 rounded-lg border bg-blue-50/50 border-blue-100">
                            <Label className="text-[10px] font-bold uppercase text-blue-700">SL Xuất BP chính</Label>
                            <Input
                              type="number"
                              placeholder="0"
                          min="0"
                          className="h-10 font-bold text-blue-900 border-blue-200"
                              value={item.quantity_out}
                              // disabled={!!item.accessory_quantity}
                              onChange={e => handleItemChange(item.localKey, "quantity_out", e.target.value)}
                            />
                          </div>
                          <div className="space-y-1 p-2 rounded-lg border bg-amber-50/50 border-amber-100">
                            <Label className="text-[10px] font-bold uppercase text-amber-700">SL PK/Hàng lỗi</Label>
                            <Input
                              type="number"
                              placeholder="0"
                              className="h-9 font-bold text-amber-900 border-amber-200"
                              value={item.accessory_quantity}
                              // disabled={!!item.quantity_out}
                              onChange={e => handleItemChange(item.localKey, "accessory_quantity", e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {ticketType !== "PACKAGING" && (
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mt-4 pt-4 border-t border-zinc-200/60">
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">Kiện hàng</Label>
                        <Input type="number" placeholder="0" className="h-10" value={item.package_count} onChange={e => handleItemChange(item.localKey, "package_count", e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">Gross Weight (KG)</Label>
                        <Input type="number" step="0.01" placeholder="0.00" className="h-10" value={item.gross_weight} onChange={e => handleItemChange(item.localKey, "gross_weight", e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">Pallet Weight (KG)</Label>
                        <Input type="number" step="0.01" placeholder="0.00" className="h-10" value={item.pallet_weight} onChange={e => handleItemChange(item.localKey, "pallet_weight", e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">KL Tịnh (kg/cái)</Label>
                        <Input type="number" step="0.01" placeholder="0.00" className="h-10" value={item.unit_net_weight} onChange={e => handleItemChange(item.localKey, "unit_net_weight", e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">Ghi chú</Label>
                        <Input placeholder="Chi tiết..." className="h-10" value={item.notes} onChange={e => handleItemChange(item.localKey, "notes", e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-bold text-zinc-500 uppercase">Net Weight (KG)</Label>
                        <Input type="number" step="0.01" placeholder="0.00" className="h-10 bg-zinc-100/50 font-bold" readOnly value={item.net_weight} />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 pt-4 border-t border-zinc-100">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="border-zinc-200 text-zinc-700 hover:bg-zinc-50 font-bold">
            Hủy
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || loading || !ticket}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
          >
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OutsourcingHistory({ type, orders, products, suppliers }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useUrlState("search", "");
  const [filterOrderId, setFilterOrderId] = useUrlState("filterOrderId", "");
  const [filterProductId, setFilterProductId] = useUrlState("filterProductId", "");
  const [filterDate, setFilterDate] = useUrlState("filterDate", "");
  const [editTicketCode, setEditTicketCode] = useState(null);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [deleteTicketId, setDeleteTicketId] = useState(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["outsourcing-tickets", type, page, pageSize, search, filterOrderId, filterProductId, filterDate],
    queryFn: () => outsourcingService.getAll({ type, page, limit: pageSize, search, order_id: filterOrderId, product_id: filterProductId, date: filterDate }),
    placeholderData: keepPreviousData
  });

  const tickets = data?.data || [];
  const total = data?.total || 0;

  const handleEdit = (ticket) => {
    setEditTicketCode(ticket.ticket_code);
    setShowEditDialog(true);
  };

  const handleDelete = (ticket) => {
    setDeleteTicketId(ticket.id);
    setShowDeleteDialog(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTicketId) return;
    setIsDeleting(true);
    try {
      await outsourcingService.delete(deleteTicketId);
      toast.success("Xóa phiếu gia công thành công!");
      setShowDeleteDialog(false);
      setDeleteTicketId(null);
      refetch();
    } catch (error) {
      console.error("Delete error:", error);
      toast.error("Lỗi khi xóa phiếu gia công");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      const exportData = await outsourcingService.exportDetailed({
        type,
        search,
        order_id: filterOrderId,
        product_id: filterProductId,
        date: filterDate
      });

      if (!exportData || exportData.length === 0) {
        toast.info("Không có dữ liệu để xuất");
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet("Phiếu Gia Công");

      // ─── Cột phếu đi (B..O = col 2..15) | Phếu về (P..Y = col 16..25)
      const diHeaders = [
        "NGÀY XUẤT ĐI", "PO NCC (MÃ PHIẾU)", "ĐƠN HÀNG", "MÃ HÀNG", "SL ORDER",
        "LOẠI HÌNH", "KIỆN", "SL XUẤT BP CHÍNH", "SL PHỤ KIỆN", "KG/CÁI", "GROSS WEIGH (KG)",
        "PALLET WEIGH (KG)", "NET WEIGH (KG)", "GHI CHÚ", "NGÀY DỰ KIẾN VỀ"
      ];
      const veHeaders = [
        "NGÀY NHẬP HÀNG", "KIỆN", "SL NHẬP BP CHÍNH", "SL NHẬP PHỤ KIỆN", "KG/CÁI", "GROSS WEIGH (KG)",
        "PALLET WEIGH (KG)", "NET WEIGH (KG)", "KG THIẾU THỪA", "GHI CHÚ"
      ];

      const diColStart = 2; // 1-indexed
      const veColStart = diColStart + diHeaders.length; // 16
      const totalCols = veColStart + veHeaders.length - 1; // 24

      // ─── Cột widths
      ws.getColumn(1).width = 6;
      diHeaders.forEach((_, i) => {
        const widths = [13, 20, 18, 22, 9, 10, 7, 12, 10, 9, 14, 14, 12, 18, 15];
        ws.getColumn(diColStart + i).width = widths[i] || 12;
      });
      veHeaders.forEach((_, i) => {
        const widths = [15, 7, 12, 12, 9, 14, 14, 12, 13, 20];
        ws.getColumn(veColStart + i).width = widths[i] || 12;
      });

      // ─── Hàng 1: group headers
      ws.getRow(1).height = 24;
      const row1 = ws.getRow(1);

      // STT - gộp 2 hàng
      const sttCell = row1.getCell(1);
      sttCell.value = "STT";
      sttCell.font = { bold: true, size: 11, color: { argb: "FF374151" } };
      sttCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
      sttCell.alignment = { horizontal: "center", vertical: "middle" };
      sttCell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };

      // "Ở phiếu đi" - nền xanh dương
      const diCell = row1.getCell(diColStart);
      diCell.value = "PHIẾU ĐI";
      diCell.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
      diCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } };
      diCell.alignment = { horizontal: "center", vertical: "middle" };
      diCell.border = { top: { style: "medium" }, bottom: { style: "medium" }, left: { style: "medium" }, right: { style: "medium" } };

      // "Ở phiếu về" - nền xanh lá đậm
      const veCell = row1.getCell(veColStart);
      veCell.value = "PHIẾU VỀ";
      veCell.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
      veCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };
      veCell.alignment = { horizontal: "center", vertical: "middle" };
      veCell.border = { top: { style: "medium" }, bottom: { style: "medium" }, left: { style: "medium" }, right: { style: "medium" } };

      // Merge hàng 1
      ws.mergeCells(1, 1, 2, 1);                               // STT
      ws.mergeCells(1, diColStart, 1, diColStart + diHeaders.length - 1); // Phếu đi
      ws.mergeCells(1, veColStart, 1, veColStart + veHeaders.length - 1); // Phếu về

      // ─── Hàng 2: tên cột chi tiết
      ws.getRow(2).height = 36;
      const row2 = ws.getRow(2);

      const subHStyle = (argbBg, argbFont = "FF000000") => ({
        font: { bold: true, size: 9, color: { argb: argbFont } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: argbBg } },
        alignment: { horizontal: "center", vertical: "middle", wrapText: true },
        border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }
      });

      // A2 trống (đã merge với A1)
      Object.assign(row2.getCell(1), subHStyle("FFE5E7EB", "FF374151"));

      diHeaders.forEach((h, i) => {
        const c = row2.getCell(diColStart + i);
        c.value = h;
        const s = subHStyle("FFBFDBFE"); // xanh dương nhạt
        c.font = s.font; c.fill = s.fill; c.alignment = s.alignment; c.border = s.border;
      });

      veHeaders.forEach((h, i) => {
        const c = row2.getCell(veColStart + i);
        c.value = h;
        const s = subHStyle("FFD1FAE5"); // xanh lá nhạt
        c.font = s.font; c.fill = s.fill; c.alignment = s.alignment; c.border = s.border;
      });

      // ─── Dữ liệu từ row 3
      exportData.forEach((e, idx) => {
        const row = ws.addRow([
          idx + 1,
          e.dispatch_date ? DateTime.fromISO(e.dispatch_date).toFormat("dd/MM/yyyy") : "",
          e.ticket_code || "",
          e.order_display || "",
          e.product_name || "",
          e.order_quantity != null ? parseFloat(e.order_quantity) : 0,
          e.processing_type || "",
          e.package_count != null ? parseFloat(e.package_count) : 0,
          e.quantity_out != null ? parseFloat(e.quantity_out) : 0,
          e.accessory_quantity != null ? parseFloat(e.accessory_quantity) : 0,
          e.unit_net_weight != null ? parseFloat(e.unit_net_weight) : 0,
          e.gross_weight != null ? parseFloat(e.gross_weight) : 0,
          e.pallet_weight != null ? parseFloat(e.pallet_weight) : 0,
          e.net_weight != null ? parseFloat(e.net_weight) : 0,
          e.notes || "",
          e.expected_return_date ? DateTime.fromISO(e.expected_return_date).toFormat("dd/MM/yyyy") : "",
          e.last_returned_at ? DateTime.fromISO(e.last_returned_at).toFormat("dd/MM/yyyy") : "",
          "",
          e.total_returned != null ? parseFloat(e.total_returned) : 0,
          e.total_accessory_returned != null ? parseFloat(e.total_accessory_returned) : 0,
          e.unit_net_weight != null ? parseFloat(e.unit_net_weight) : 0,
          e.return_gross_weight != null ? parseFloat(e.return_gross_weight) : 0,
          e.return_pallet_weight != null ? parseFloat(e.return_pallet_weight) : 0,
          e.return_net_weight != null ? parseFloat(e.return_net_weight) : 0,
          e.return_missing_weight != null ? parseFloat(e.return_missing_weight) : 0,
          e.return_notes ? (e.notes ? `${e.notes} | ${e.return_notes}` : e.return_notes) : "",
        ]);
        row.height = 18;
        row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
        // Nền màu xen kẽ cho dễ đọc
        const rowBg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
        for (let c = 1; c <= totalCols; c++) {
          const cell = row.getCell(c);
          if (!cell.fill || cell.fill.fgColor?.argb === "FFFFFFFF") {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rowBg } };
          }
          cell.border = { top: { style: "hair" }, bottom: { style: "hair" }, left: { style: "thin" }, right: { style: "thin" } };
        }
      });

      // ─── Xuất file
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `phieu_gia_cong_${type === 'PLATING' ? 'xi_ma' : 'dong_goi'}_${DateTime.now().toFormat('yyyyMMdd_HHmm')}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);

      toast.success("Đã xuất file Excel thành công!");
    } catch (err) {
      console.error("Export Excel Error:", err);
      toast.error("Lỗi khi xuất file Excel");
    }
  };

  // Phiếu giao hàng đi gia công: mở xem trước rồi in trực tiếp (không xuất file)
  const [slipOpen, setSlipOpen] = useState(false);
  const [slipData, setSlipData] = useState(null);

  // kind: "out" = Phiếu đi (xuất sang NCC), "in" = Phiếu về (nhận hàng từ NCC),
  // "workshop" = Phiếu xuống xưởng (xuất hàng đã nhận về cho xưởng sản xuất)
  const handleOpenSlip = async (ticketRow, kind) => {
    try {
      const res = await outsourcingService.getByCode(ticketRow.ticket_code);
      const ticket = res.ticket;
      if (!ticket?.items?.length) {
        toast.info("Phiếu này chưa có hàng để in");
        return;
      }
      const history = res.history || [];
      if (kind !== "out" && history.length === 0) {
        toast.info("Phiếu này chưa có hàng về để in");
        return;
      }
      setSlipData({
        kind,
        ticket,
        history,
        supplier: suppliers.find(s => String(s.id) === String(ticket.supplier_id)) || null,
      });
      setSlipOpen(true);
    } catch (err) {
      console.error("Open slip error:", err);
      toast.error("Lỗi khi tải phiếu để in");
    }
  };

  const renderRowActions = (row) => {
    const btn = "p-2 rounded-xl text-zinc-400 transition-all active:scale-95 border border-transparent hover:bg-white hover:shadow-md";
    return (
      <>
        {type === "PLATING" && (
          <DropdownMenu>
            <DropdownMenuTrigger
              title="In phiếu"
              onClick={e => e.stopPropagation()}
              className={cn(btn, "hover:text-emerald-600 hover:border-emerald-100")}
            >
              <Printer className="w-4 h-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" onClick={e => e.stopPropagation()} className="min-w-[140px]">
              <DropdownMenuItem onClick={() => handleOpenSlip(row, "out")} className="font-bold cursor-pointer">
                Phiếu xuất kho đi
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleOpenSlip(row, "in")} className="font-bold cursor-pointer">
                Phiếu nhập kho về
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleOpenSlip(row, "workshop")} className="font-bold cursor-pointer">
                Phiếu xuống xưởng
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <button
          type="button"
          title="Chỉnh sửa"
          onClick={e => { e.stopPropagation(); handleEdit(row); }}
          className={cn(btn, "hover:text-indigo-600 hover:border-indigo-100")}
        >
          <Edit className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Xóa bản ghi"
          onClick={e => { e.stopPropagation(); handleDelete(row); }}
          className={cn(btn, "hover:text-red-600 hover:border-red-100")}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </>
    );
  };

  let columns = [
    {
      id: "ticket_code",
      label: "Mã phiếu",
      className: "font-black text-indigo-600",
      format: (val) => <span className="font-['Outfit']">{val}</span>
    },
    {
      id: "supplier",
      label: "Nhà cung cấp",
      format: (val) => val || "—"
    },
    {
      id: "order_code",
      label: "Gồm Đơn hàng",
      className: "font-bold text-zinc-700 max-w-[150px] truncate",
      format: (val) => val || "—"
    },
    {
      id: "product_name",
      label: "Gồm Mã hàng",
      className: "font-medium max-w-[150px] truncate",
      format: (val) => val || "—"
    },
    {
      id: "total_packages",
      label: "Số kiện",
      className: "font-bold text-slate-600 tabular-nums text-center",
      format: (val) => val || 0
    },
    {
      id: "quantity_out",
      label: "SL Xuất BP Chính",
      className: "font-black text-blue-600 tabular-nums text-right",
      format: (val) => parseFloat(val).toLocaleString()
    },
    {
      id: "accessory_quantity",
      label: "SL Phụ kiện",
      className: "font-bold text-amber-600 tabular-nums text-right",
      format: (val) => parseFloat(val || 0).toLocaleString()
    },
    {
      id: "total_returned",
      label: "Tổng Về",
      className: "font-black text-emerald-600 tabular-nums text-right",
      format: (val) => parseFloat(val).toLocaleString()
    },
    {
      id: "status",
      label: "Trạng thái",
      format: (val) => {
        if (val === 'COMPLETED') return <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">Hoàn thành</Badge>;
        if (val === 'PARTIAL') return <Badge className="bg-amber-50 text-amber-700 border-amber-200">Một phần</Badge>;
        return <Badge variant="secondary" className="bg-zinc-100 text-zinc-500">Đang chờ</Badge>;
      }
    },
    getAuditColumn()
  ];

  if (type === 'PACKAGING') {
    columns = [
      { id: "order_code", label: "Gồm Đơn hàng", className: "font-bold text-zinc-700 max-w-[150px] truncate", format: (val) => val || "—" },
      { id: "product_name", label: "Gồm Mã hàng", className: "font-medium max-w-[150px] truncate", format: (val) => val || "—" },
      { id: "packing_specification", label: "Quy cách", className: "italic text-[11px] text-zinc-500 max-w-[120px] truncate", format: (val) => val || "—" },
      { id: "quantity_out", label: "Đã đóng gói", className: "font-black text-blue-600 tabular-nums text-right", format: (val) => parseFloat(val).toLocaleString() },
      {
        id: "status", label: "Trạng thái", format: (val) => {
          if (val === 'COMPLETED') return <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">Hoàn thành</Badge>;
          return <Badge variant="secondary" className="bg-zinc-100 text-zinc-500">Hoàn thành</Badge>;
        }
      },
      getAuditColumn()
    ];
  }

  const activeFilterCount = [filterDate, filterOrderId, filterProductId].filter(Boolean).length;
  const outsourcingFilterChips = [
    filterDate && {
      key: "date",
      label: "Ngày",
      value: DateTime.fromISO(filterDate).toFormat("dd/MM/yyyy"),
      onRemove: () => setFilterDate(""),
    },
    filterOrderId && {
      key: "order",
      label: "Đơn hàng",
      value: orders.find((o) => String(o.id) === String(filterOrderId))?.name || filterOrderId,
      onRemove: () => setFilterOrderId(""),
    },
    filterProductId && {
      key: "product",
      label: "Mã hàng",
      value: products.find((p) => String(p.id) === String(filterProductId))?.name || filterProductId,
      onRemove: () => setFilterProductId(""),
    },
  ].filter(Boolean);
  const clearFilters = () => {
    setFilterDate("");
    setFilterOrderId("");
    setFilterProductId("");
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 md:p-5">
        <div className="mb-3 flex items-center justify-between">
          {/* <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-zinc-500">
            <Filter className="h-3.5 w-3.5" />
            Bộ lọc
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] text-white">{activeFilterCount}</span>
            )}
          </div> */}
          {activeFilterCount > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters} className="h-8 gap-1.5 text-xs font-bold text-zinc-500 hover:text-red-600">
              <RotateCcw className="h-3.5 w-3.5" /> Xóa lọc
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Ngày</Label>
            <PremiumDatePicker date={filterDate} onSelect={setFilterDate} placeholder="Tất cả ngày" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Đơn hàng</Label>
            <OrderSelect value={filterOrderId} onChange={setFilterOrderId} orders={orders} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Mã hàng</Label>
            <ProductSelect
              value={filterProductId}
              onChange={setFilterProductId}
              products={filterOrderId ? (orders.find(o => String(o.id) === String(filterOrderId))?.products || []) : products}
            />
          </div>
          <Button
            onClick={handleExportExcel}
            variant="outline"
            className="h-10 w-full gap-2 border-emerald-200 bg-emerald-50 font-bold text-emerald-700 hover:bg-emerald-100 md:w-auto"
          >
            <Download className="h-4 w-4" /> Xuất Excel
          </Button>
        </div>
        <div className="mt-3">
          <ActiveFilterChips
            chips={outsourcingFilterChips}
            onClearAll={clearFilters}
          />
        </div>
      </div>

      <GenericTable
        data={tickets}
        columns={columns}
        isLoading={isLoading}
        isFetching={isFetching}
        isServerSide={true}
        totalItems={total}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        initialSearch={search}
        onSearchChange={setSearch}
        onEdit={handleEdit}
        onDelete={handleDelete}
        renderActions={renderRowActions}
      />

      <OutsourcingSlipDialog open={slipOpen} onOpenChange={setSlipOpen} data={slipData} />

      <EditOutsourcingTicketDialog
        open={showEditDialog}
        onOpenChange={(open) => {
          setShowEditDialog(open);
          if (!open) setEditTicketCode(null);
        }}
        ticketCode={editTicketCode}
        type={type}
        orders={orders}
        products={products}
        suppliers={suppliers}
        onSaved={refetch}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="rounded-2xl border border-zinc-200 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-red-600">Xác nhận xóa phiếu gia công</DialogTitle>
            <DialogDescription className="mt-2 text-sm font-medium text-zinc-600">
              Bạn có chắc chắn muốn xóa phiếu này? Hành động này không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-6">
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)} className="rounded-lg border-zinc-200 font-bold text-zinc-700 hover:bg-zinc-50">
              Hủy
            </Button>
            <Button onClick={handleConfirmDelete} disabled={isDeleting} className="rounded-lg bg-red-600 font-bold text-white hover:bg-red-700">
              {isDeleting ? "Đang xóa..." : "Xóa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const fmtSlipNum = (v, digits = 2) => {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  return Number.isNaN(n) ? "" : n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
const fmtSlipDate = (iso) => (iso ? DateTime.fromISO(iso).toFormat("dd/MM/yyyy") : "");
const SLIP_MIN_ROWS = 12;
const SLIP_HEADERS = ["STT", "NGÀY GIAO", "ĐƠN HÀNG", "TÊN SP", "KIỆN", "PCS", "KG/AL", "SL KG theo PO", "KG/PL", "TỔNG KG"];

// Nội dung phiếu gia công (dùng chung cho xem trước và bản in)
function SlipSheet({ data }) {
  const { ticket, supplier } = data;
  const items = ticket.items || [];
  const rowCount = Math.max(SLIP_MIN_ROWS, items.length);
  const now = DateTime.now();
  const cell = "border border-black px-1.5 py-1";

  return (
    <div className="bg-white text-black text-[12px] leading-snug" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
      <div>
        <p className="font-bold">Công ty CP gia công cơ khí Prosimex</p>
        <p>Địa chỉ: 22B Nguyễn Thị Chiên, ấp Cây Sộp, Tân An Hội, Củ Chi, TP.HCM</p>
        <p>SĐT: 02.837.355.357</p>
        <p>MST: 0318979193</p>
      </div>

      <p className="mt-4 text-center text-base font-bold uppercase">PHIẾU XUẤT KHO ĐI GIA CÔNG</p>
      <p className="text-center italic">Ngày {fmtSlipDate(ticket.dispatch_date) || now.toFormat("dd/MM/yyyy")}</p>

      <div className="mt-4">
        <p className="font-bold">Công ty: {supplier?.name || ticket.supplier || "—"}</p>
        <p>Địa chỉ: {supplier?.address || ""}</p>
        <p>SĐT: {supplier?.phone || ""}</p>
      </div>

      <div className="mt-4 space-y-0.5">
        <p className="text-sm font-bold">PO: {ticket.ticket_code}</p>
        <p>Lý do xuất: Xuất hàng đi gia công</p>
        <p>Ngày trả hàng: {fmtSlipDate(ticket.expected_return_date) || "—"}</p>
      </div>

      <table className="mt-4 w-full border-collapse text-[11px]">
        <thead>
          <tr>
            {SLIP_HEADERS.map(h => (
              <th key={h} className={cn(cell, "text-center font-bold")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }, (_, i) => {
            const it = items[i];
            const qty = it ? (parseFloat(it.quantity_out) || parseFloat(it.accessory_quantity) || null) : null;
            return (
              <tr key={i} className="h-6">
                <td className={cn(cell, "text-center")}>{i + 1}</td>
                <td className={cn(cell, "text-center")}>{it ? fmtSlipDate(ticket.dispatch_date) : ""}</td>
                <td className={cell}>{it ? [it.order_code, it.order_name].filter(Boolean).join(" - ") : ""}</td>
                <td className={cell}>{it?.product_name || ""}</td>
                <td className={cn(cell, "text-right")}>{it ? fmtSlipNum(it.package_count, 0) : ""}</td>
                <td className={cn(cell, "text-right")}>{fmtSlipNum(qty, 0)}</td>
                <td className={cn(cell, "text-right")}>{it ? fmtSlipNum(it.unit_net_weight) : ""}</td>
                <td className={cn(cell, "text-right")}>{it ? fmtSlipNum(it.gross_weight) : ""}</td>
                <td className={cn(cell, "text-right")}>{it ? fmtSlipNum(it.pallet_weight) : ""}</td>
                <td className={cn(cell, "text-right")}>{it ? fmtSlipNum(it.net_weight) : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="mt-3 text-right italic">
        TP HCM, NGÀY {now.toFormat("dd")} THÁNG {now.toFormat("MM")} NĂM {now.toFormat("yyyy")}
      </p>
      <div className="mt-2 flex justify-between text-center font-bold">
        <div className="w-1/3">
          <p>Thủ kho</p>
          <div className="h-20" />
        </div>
        <div className="w-1/3">
          <p>Người nhận hàng</p>
          <div className="h-20" />
        </div>
      </div>
    </div>
  );
}

// Dòng hàng của Phiếu về: mỗi lần nhận về tách BP chính và PK/Lỗi thành dòng riêng
function buildReturnRows(data) {
  const items = data.ticket.items || [];
  const history = [...(data.history || [])].sort((a, b) => new Date(a.returned_at) - new Date(b.returned_at));
  const rows = [];
  history.forEach(r => {
    const it = items.find(i => String(i.id) === String(r.ticket_item_id));
    const order = it ? [it.order_code, it.order_name].filter(Boolean).join(" - ") : "";
    const name = it?.product_name || r.product_name || "";
    const main = parseFloat(r.quantity_returned) || 0;
    const acc = parseFloat(r.accessory_quantity_returned) || 0;
    if (main > 0) rows.push({ order, name, qty: main });
    if (acc > 0) rows.push({ order, name: `${name} (PK/Lỗi)`, qty: acc });
  });
  return rows;
}

// Phiếu nhập hàng mạ, sơn về và Phiếu xuất xuống xưởng (cùng bảng hàng, khác tiêu đề và thông tin đầu phiếu)
function ReturnSlipSheet({ data }) {
  const { ticket, supplier, history } = data;
  const isWorkshop = data.kind === "workshop";
  const rows = buildReturnRows(data);
  const rowCount = Math.max(SLIP_MIN_ROWS, rows.length);
  const latest = history.reduce((acc, r) => (!acc || new Date(r.returned_at) > new Date(acc) ? r.returned_at : acc), null);
  const day = latest ? DateTime.fromISO(latest) : DateTime.now();
  const cell = "border border-black px-1.5 py-1";

  return (
    <div className="bg-white text-black text-[12px] leading-snug" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
      <div className="flex justify-between gap-6">
        <div>
          <p className="font-bold">Công ty CP gia công cơ khí Prosimex</p>
          <p>22B, Nguyễn Thị Chiên, ấp Cây Sộp, Tân An Hội, Củ Chi, TP.HCM</p>
          <p>MST: 0318979193</p>
        </div>
        <div className="text-right text-[10px] italic">
          <p>Mẫu số 02 - VT</p>
          <p>Ban hành theo QĐ số 15/2006/QĐ-BTC</p>
          <p>ngày 20/03/2006 của BT BTC</p>
        </div>
      </div>

      <p className="mt-4 text-center text-base font-bold uppercase">
        {isWorkshop ? "Phiếu xuất hàng mạ, sơn, xuống xưởng" : "Phiếu nhập hàng mạ, sơn về"}
      </p>
      <p className="text-center italic">Ngày {day.toFormat("dd")} / {day.toFormat("MM")} / {day.toFormat("yyyy")}</p>

      <div className="mt-4 space-y-0.5">
        {isWorkshop ? (
          <>
            <p>Người nhận hàng: </p>
            <p>Bộ phận: ĐÓNG GÓI</p>
            <p>Lý do xuất kho: Xuất cho xưởng sản xuất</p>
            <p>Xuất tại kho: 22B Nguyễn Thị Chiên, ấp Cây Sộp, Tân An Hội, Củ Chi, TP.HCM</p>
          </>
        ) : (
          <>
            <p>Người xuất hàng: {supplier?.name || ticket.supplier || "—"}</p>
            <p>Bộ phận: KHO TỔNG</p>
            <p>Lý do xuất kho: Nhập kho Cty PROSIMEX</p>
            <p>Nhập kho tại: 22B Nguyễn Thị Chiên, ấp Cây Sộp, Tân An Hội, Củ Chi, TP.HCM</p>
          </>
        )}
        <p className="font-bold">PO: {ticket.ticket_code}</p>
      </div>

      <table className="mt-3 w-full border-collapse text-[11px]">
        <thead>
          <tr>
            {["STT", "ĐƠN HÀNG VÀ PO", "TÊN HÀNG", "ĐVT", "SỐ LƯỢNG", "SỐ PCS"].map(h => (
              <th key={h} className={cn(cell, "text-center font-bold")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }, (_, i) => {
            const r = rows[i];
            return (
              <tr key={i} className="h-6">
                <td className={cn(cell, "text-center")}>{i + 1}</td>
                <td className={cell}>
                  {r && (
                    <>
                      <span>{r.order}</span>
                      {r.order && <br />}
                      <span>PO: {ticket.ticket_code}</span>
                    </>
                  )}
                </td>
                <td className={cell}>{r?.name || ""}</td>
                <td className={cn(cell, "text-center")}>{r ? "cái" : ""}</td>
                <td className={cn(cell, "text-right")}>{r ? fmtSlipNum(r.qty, 0) : ""}</td>
                <td className={cell}></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-6 flex justify-between text-center font-bold">
        <div className="w-1/3">
          <p>Thủ kho</p>
          <div className="h-20" />
        </div>
        <div className="w-1/3">
          <p>Người nhận hàng</p>
          <div className="h-20" />
        </div>
      </div>
    </div>
  );
}

// Hộp thoại xem trước phiếu và in. Khi in, chỉ bản phiếu ở body được hiển thị.
function OutsourcingSlipDialog({ open, onOpenChange, data }) {
  const titles = { out: "Phiếu xuất kho đi", in: "Phiếu nhập kho về", workshop: "Phiếu xuống xưởng" };
  const isReturnSheet = data?.kind === "in" || data?.kind === "workshop";
  const body = data && (isReturnSheet ? <ReturnSlipSheet data={data} /> : <SlipSheet data={data} />);
  const title = `${titles[data?.kind] || "Phiếu"} ${data?.ticket?.ticket_code || ""}`;
  return (
    <>
      <style>{`
        @media print {
          body > * { display: none !important; }
          body > #outsourcing-slip-print { display: block !important; }
          @page { size: A4; margin: 12mm; }
        }
      `}</style>
      {data && createPortal(
        <div id="outsourcing-slip-print" className="hidden">
          {body}
        </div>,
        document.body
      )}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[90vw] max-w-[90vw] max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-zinc-900">
              {title}
            </DialogTitle>
          </DialogHeader>
          <div className="rounded-xl border border-zinc-200 p-6">
            {body}
          </div>
          <DialogFooter className="gap-2 pt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-lg border-zinc-200 font-bold text-zinc-700 hover:bg-zinc-50">
              Đóng
            </Button>
            <Button onClick={() => window.print()} className="gap-2 rounded-lg bg-indigo-600 font-bold text-white hover:bg-indigo-700">
              <Printer className="h-4 w-4" /> In phiếu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
