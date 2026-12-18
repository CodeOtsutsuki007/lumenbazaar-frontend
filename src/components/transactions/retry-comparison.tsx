"use client";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { paymentActivityStatus, type PaymentActivity } from "@/services/payments";

export function RetryComparison({
  first,
  second,
  onClose
}: {
  first: PaymentActivity;
  second: PaymentActivity;
  onClose: () => void;
}) {
  const hash = (a: PaymentActivity) => a.settlement?.transactionHash ?? a.receipt?.transactionHash;
  const ledger = (a: PaymentActivity) =>
    a.receipt?.ledger == null ? undefined : String(a.receipt.ledger);
  const fields: Array<[string, string | null | undefined, string | null | undefined]> = [
    [
      "Amount / asset",
      first.attempt.amount + " " + first.attempt.assetCode,
      second.attempt.amount + " " + second.attempt.assetCode
    ],
    ["Destination", first.attempt.payTo, second.attempt.payTo],
    ["Transaction hash", hash(first), hash(second)],
    ["Ledger", ledger(first), ledger(second)],
    ["Status", paymentActivityStatus(first), paymentActivityStatus(second)],
    ["Attempt time", first.attempt.createdAt, second.attempt.createdAt]
  ];
  const value = (v: string | null | undefined) => v ?? "Evidence not recorded";
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <h2 className="text-lg font-semibold">Retry evidence comparison</h2>
        <Button onClick={onClose} type="button" variant="secondary">
          Close
        </Button>
      </CardHeader>
      <CardBody className="space-y-3">
        <p className="text-sm text-slate-600">
          Same payment correlation ID: {first.receipt?.correlationId}. Differences show changed
          evidence only and do not determine validity.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead>
              <tr>
                <th className="p-2">Evidence</th>
                <th className="p-2">{first.attempt.id}</th>
                <th className="p-2">{second.attempt.id}</th>
              </tr>
            </thead>
            <tbody>
              {fields.map(([label, left, right]) => (
                <tr className={left !== right ? "border-t bg-amber-50" : "border-t"} key={label}>
                  <th className="p-2 font-medium">
                    {label}
                    {left !== right ? (
                      <span className="ml-2 text-xs text-amber-800">Changed</span>
                    ) : null}
                  </th>
                  <td className="break-all p-2">{value(left)}</td>
                  <td className="break-all p-2">{value(right)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">
          Missing values mean the backend did not provide that evidence.
        </p>
      </CardBody>
    </Card>
  );
}
