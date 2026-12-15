"use client";

import React, { useState } from "react";
import { Send, Mail, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui";

interface SendPoButtonProps {
  poId: string;
  poNumber: string;
  poDate: string;
  supplier: {
    name: string;
    email?: string | null;
    contactPerson?: string | null;
  };
  details: {
    itemName: string;
    qty: number;
    unit: string;
  }[];
  purposeProject?: string | null;
  expectedDelivery?: string | null;
  onSendPoAction: (poId: string) => Promise<{ success?: boolean; error?: string } | void>;
}

export default function SendPoButton({
  poId,
  poNumber,
  poDate,
  supplier,
  details,
  purposeProject,
  expectedDelivery,
  onSendPoAction,
}: SendPoButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    try {
      setLoading(true);

      // 1. Eksekusi server action untuk ubah status ke WAITING_DELIVERY dan kirim notifikasi internal & supplier
      await onSendPoAction(poId);

      // 2. Siapkan format email untuk Gmail
      const baseUrl = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
      const subject = `[VELTO] Official Purchase Order: ${poNumber} - SRI`;

      const itemList = details
        .slice(0, 15)
        .map((d, i) => `${i + 1}. ${d.itemName} - ${d.qty} ${d.unit}`)
        .join("\n");
      const moreItems = details.length > 15 ? `\n...and ${details.length - 15} more items.` : "";

      const contactText = supplier.contactPerson ? `Attn: ${supplier.contactPerson}\n` : "";
      const purposeText = purposeProject ? `Purpose / Project: ${purposeProject}\n` : "";
      const deliveryText = expectedDelivery ? `Expected Delivery: ${expectedDelivery}\n` : "";

      const body = `Dear ${supplier.name},\n${contactText}\nPlease find enclosed our official Purchase Order (PO) as follows:\n\nPO Number: ${poNumber}\nPO Date: ${poDate}\n${purposeText}${deliveryText}\nItem Details:\n${itemList}${moreItems}\n\nPlease review this order, submit your digital signature confirmation, and schedule delivery via the VELTO Supplier Portal link below:\n${baseUrl}/supplier/purchase-orders/${poId}\n\nThank you for your cooperation.\n\nBest regards,\nVELTO Purchasing Team`;

      const toEmail = supplier.email || "";
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      // 3. Buka Gmail di tab baru
      const win = window.open(gmailUrl, "_blank");
      if (!win) {
        // Jika pop-up diblokir browser, arahkan via window.location
        window.location.href = gmailUrl;
      }
    } catch (err) {
      console.error("Error sending PO:", err);
      alert("Failed to send Purchase Order. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant="primary"
      disabled={loading}
      onClick={handleSend}
      className="gap-1.5 font-bold shadow-xs cursor-pointer"
      title="Send PO to Supplier, send notification, and open official Gmail draft"
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Sending...</span>
        </>
      ) : (
        <>
          <Send className="w-4 h-4" />
          <span>Send to Supplier</span>
          <Mail className="w-3.5 h-3.5 text-blue-200" />
        </>
      )}
    </Button>
  );
}
