import CloudflareSection from "../Cloudflare";
import { consolePage } from "../shell";

consolePage("domains", ({ tenant, canManage }) => <CloudflareSection tenantId={tenant.id} canManage={canManage} />);
