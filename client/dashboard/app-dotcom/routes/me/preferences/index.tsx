import { isEnabled } from '@automattic/calypso-config';
import { __ } from '@wordpress/i18n';
import PreferencesAppearance from '../../../../account/appearance/components/appearance-summary';
import PreferencesBlockedSites from '../../../../account/blocked-sites/components/blocked-sites-summary';
import PreferencesDefaultsSummary from '../../../../account/landing-page/components/landing-page-summary';
import PreferencesLanguage from '../../../../account/language/components/language-summary';
import PreferencesAiMcp from '../../../../account/mcp/components/mcp-summary';
import PreferencesPrivacy from '../../../../account/privacy/components/privacy-summary';
import PreferencesReader from '../../../../account/reader-settings/components/reader-settings-summary';
import PreferencesWordPressLabs from '../../../../account/wordpress-labs/components/wordpress-labs-summary';
import { useAppContext } from '../../../../app/context';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { SummaryButtonList } from '../../../../components/summary-button-list';

export default function PreferencesScreen() {
	const { supports } = useAppContext();

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Preferences' ) }
					description={ __( 'Customize your account preferences and settings.' ) }
				/>
			}
		>
			<SummaryButtonList>
				{ isEnabled( 'wordpress-labs' ) ? <PreferencesWordPressLabs /> : null }
				<PreferencesAppearance />
				{ isEnabled( 'mcp-settings' ) ? <PreferencesAiMcp /> : null }
				<PreferencesLanguage />
				<PreferencesDefaultsSummary />
				<PreferencesPrivacy />
				{ supports.reader ? <PreferencesReader /> : null }
				{ supports.reader ? <PreferencesBlockedSites /> : null }
			</SummaryButtonList>
		</PageLayout>
	);
}
