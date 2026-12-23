import { AssumptionsForm } from "../../../components/AssumptionsForm";
import { loadPageData } from "../../../server/page-data";

export default async function AssumptionsPage() {
  const { assumptions } = await loadPageData();
  return <AssumptionsForm assumptions={assumptions} />;
}
