import { FixPage } from '../../../../../frustration-led/components/fix-page';

export default function SiteFix( { siteSlug, problem }: { siteSlug: string; problem: string } ) {
	return <FixPage siteSlug={ siteSlug } problem={ problem } />;
}
