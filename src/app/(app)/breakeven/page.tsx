import { BreakevenTool } from "../../../components/BreakevenTool";
import { loadPageData } from "../../../server/page-data";

export default async function BreakevenPage() {
  const data = await loadPageData();
  return <BreakevenTool {...data} />;
}
