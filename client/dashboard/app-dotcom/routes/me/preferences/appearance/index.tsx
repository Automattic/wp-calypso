import {
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useColorScheme, type ColorScheme } from 'calypso/lib/color-scheme/shared';
import { useAnalytics } from '../../../../../app/analytics';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { Card, CardBody } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { SectionHeader } from '../../../../../components/section-header';

const TRACKS_EVENT = 'calypso_dashboard_color_scheme_change';
const TRACKS_SOURCE = 'preferences_appearance';

export default function PreferencesAppearanceScreen() {
	const { colorScheme, setColorScheme } = useColorScheme();
	const { recordTracksEvent } = useAnalytics();

	const handleColorSchemeChange = ( value: string | number | undefined ) => {
		const nextColorScheme = value as ColorScheme;
		const previousColorScheme = colorScheme;

		setColorScheme( nextColorScheme, {
			onSuccess: () => {
				recordTracksEvent( TRACKS_EVENT, {
					color_scheme: nextColorScheme,
					previous_color_scheme: previousColorScheme,
					source: TRACKS_SOURCE,
				} );
			},
		} );
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Appearance' ) }
					description={ __( 'Customize the appearance.' ) }
				/>
			}
		>
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						<SectionHeader
							level={ 3 }
							title={ __( 'Color scheme' ) }
							description={ __(
								'Set the dashboard appearance to light, dark, or your system setting. This setting will also apply to other supported surface areas.'
							) }
						/>
						<ToggleGroupControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							isBlock
							label={ __( 'Color scheme' ) }
							value={ colorScheme }
							onChange={ handleColorSchemeChange }
						>
							<ToggleGroupControlOption value="light" label={ __( 'Light' ) } />
							<ToggleGroupControlOption value="dark" label={ __( 'Dark' ) } />
							<ToggleGroupControlOption value="system" label={ __( 'Auto' ) } />
						</ToggleGroupControl>
					</Stack>
				</CardBody>
			</Card>
		</PageLayout>
	);
}
