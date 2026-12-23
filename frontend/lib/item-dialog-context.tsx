"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useDescribeError } from "@/lib/errors";
import { useItem } from "@/lib/hooks/use-items";

const ItemDetailDialog = dynamic(
  () => import("@/components/item-detail-dialog").then((m) => m.ItemDetailDialog),
  { ssr: false },
);

const ItemDialogContext = createContext<((itemId: string) => void) | null>(null);

function OpenItem({ itemId, onClose }: { itemId: string; onClose: () => void }) {
  const t = useTranslations("wardrobe");
  const describeError = useDescribeError();
  const { data: item, error } = useItem(itemId);

  useEffect(() => {
    if (!error) return;
    toast.error(describeError(error, t("errors.loadFailed")));
    onClose();
  }, [error, describeError, t, onClose]);

  return (
    <ItemDetailDialog item={item ?? null} open onOpenChange={(open) => !open && onClose()} />
  );
}

/** Shows an item on top of the page it was opened from, so that closing it leads back there. */
export function ItemDialogProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [itemId, setItemId] = useState<string | null>(null);
  const close = useCallback(() => setItemId(null), []);

  // A link inside the dialog, for example to an outfit, leaves the page.
  useEffect(() => close(), [pathname, close]);

  const open = useMemo(() => setItemId as (itemId: string) => void, []);
  return (
    <ItemDialogContext.Provider value={open}>
      {children}
      {itemId && <OpenItem key={itemId} itemId={itemId} onClose={close} />}
    </ItemDialogContext.Provider>
  );
}

type ItemLinkProps = Omit<ComponentProps<typeof Link>, "href"> & { itemId: string };

/** A link to an item that opens it in place. It stays a real link for new tabs and copying. */
export function ItemLink({ itemId, onClick, ...props }: ItemLinkProps) {
  const open = useContext(ItemDialogContext);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (!open || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    open(itemId);
  };

  return <Link href={`/dashboard/wardrobe?item=${itemId}`} onClick={handleClick} {...props} />;
}
