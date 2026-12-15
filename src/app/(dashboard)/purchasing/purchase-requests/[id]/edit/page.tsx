import PurchaseRequestForm from "@/components/purchasing/PurchaseRequestForm";

export default async function EditPurchaseRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PurchaseRequestForm mode="edit" prId={id} />;
}
