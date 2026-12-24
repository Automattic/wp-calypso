import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ActionList } from '../../../../components/action-list';
import Notice from '../../../../components/notice';
import { Text } from '../../../../components/text';

interface SetupStepsProps {
	wpAdminInstallUrl: string;
	isWooPaymentsActive: boolean;
	isInstalled: boolean;
	isInstalling: boolean;
	hasError: boolean;
	onInstallClick: () => void;
	onVisitWpAdminClick: () => void;
	onViewCommissionsClick: () => void;
}

const installInstruction = __(
	'Click the button and we’ll automatically install and activate the plugin for you. Then we’ll launch WP-Admin so you can configure the final steps.'
);

export default function SetupSteps( {
	wpAdminInstallUrl,
	isWooPaymentsActive,
	isInstalled,
	isInstalling,
	hasError,
	onInstallClick,
	onVisitWpAdminClick,
	onViewCommissionsClick,
}: SetupStepsProps ) {
	return (
		<Stack direction="column" gap="xl">
			{ hasError && (
				<Notice variant="error">
					<Text>
						{ __(
							'WooPayments couldn’t be installed automatically. Install it from WP-Admin instead.'
						) }
					</Text>
				</Notice>
			) }
			<ActionList title={ __( 'Next steps' ) }>
				<ActionList.ActionItem
					layout="stacked"
					title={ __( 'Install and activate the plugin on WP-Admin' ) }
					description={ installInstruction }
					actions={
						hasError ? (
							<Button
								variant="primary"
								size="compact"
								href={ wpAdminInstallUrl }
								target="_blank"
								rel="noopener noreferrer"
								onClick={ onVisitWpAdminClick }
							>
								{ __( 'Visit WP-Admin ↗' ) }
							</Button>
						) : (
							<Button
								variant="primary"
								size="compact"
								disabled={ isInstalling }
								isBusy={ isInstalling }
								onClick={ onInstallClick }
							>
								{ isInstalled || isWooPaymentsActive
									? __( 'Finish setup ↗' )
									: __( 'Install the WooPayments plugin ↗' ) }
							</Button>
						)
					}
				/>
			</ActionList>
			<Stack gap="sm" align="center" justify="flex-start">
				<Button variant="tertiary" onClick={ onViewCommissionsClick }>
					{ __( 'View WooPayments commissions' ) }
				</Button>
			</Stack>
		</Stack>
	);
}
