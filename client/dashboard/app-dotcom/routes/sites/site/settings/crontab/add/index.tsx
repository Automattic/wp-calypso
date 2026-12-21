import CrontabForm from '../../../../../../../sites/crontab/components/crontab-form';

export default function SiteSettingsCrontabAddScreen( { siteSlug }: { siteSlug: string } ) {
	return <CrontabForm siteSlug={ siteSlug } />;
}
