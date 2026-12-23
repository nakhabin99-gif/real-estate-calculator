import { CashflowTable } from "../../../components/CashflowTable";
import { loadPageData } from "../../../server/page-data";

export default async function CashflowPage() {
  const data = await loadPageData();
  return <CashflowTable {...data} />;
}
