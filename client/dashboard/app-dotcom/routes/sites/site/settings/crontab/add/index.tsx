import CrontabForm from '../../../../../../../sites/crontab/components/crontab-form';

export default function AddCrontab( { siteSlug }: { siteSlug: string } ) {
	return <CrontabForm siteSlug={ siteSlug } />;
}
