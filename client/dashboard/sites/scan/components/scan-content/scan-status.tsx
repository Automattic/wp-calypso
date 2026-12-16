import { __experimentalSpacer as Spacer } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Progress, Stack } from '@wordpress/ui';
import { useId } from 'react';
import { Text } from '../../../../components/text';
import { ThemedIllustration } from '../../../../components/themed-illustration';
import scanScanningIllustrationDark from './scan-scanning-illustration-dark.svg';
import scanScanningIllustration from './scan-scanning-illustration.svg';
import type { ScanState } from '../../hooks/use-scan-state';

interface ScanStatusProps {
	scanState: ScanState;
}

export function ScanStatus( { scanState }: ScanStatusProps ) {
	const { status, scan } = scanState;
	const titleId = useId();

	if ( status !== 'enqueued' && status !== 'running' ) {
		return null;
	}

	const statusContent = {
		enqueued: {
			title: __( 'Preparing to Scan…' ),
			description: __( 'We are starting to scan your site now.' ),
		},
		running: {
			title: __( 'Scanning in progress' ),
			description: __( 'We’re scanning your site for threats…' ),
		},
	};

	const { title, description } = statusContent[ status as 'enqueued' | 'running' ] || {
		title: '',
		description: '',
	};

	return (
		<Spacer marginBottom={ 24 } marginTop={ 12 }>
			<Stack direction="column" gap="sm" align="center" justify="center">
				<ThemedIllustration
					light={ scanScanningIllustration }
					dark={ scanScanningIllustrationDark }
					alt={ __( 'Scan scanning illustration' ) }
					width={ 408 }
					height={ 280 }
				/>
				<Text id={ titleId } weight={ 500 } size={ 20 }>
					{ title }
				</Text>
				<Text variant="muted">{ description }</Text>
				{ status === 'running' && (
					<Progress.Root
						aria-labelledby={ titleId }
						value={ scan?.current?.progress ?? 0 }
						className="dashboard-scan__progress-bar"
					>
						<Progress.Track>
							<Progress.Indicator />
						</Progress.Track>
					</Progress.Root>
				) }
			</Stack>
		</Spacer>
	);
}
