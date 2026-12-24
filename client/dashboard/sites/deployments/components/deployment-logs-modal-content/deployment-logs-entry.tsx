import { deploymentRunLogDetailQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button, Spinner } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState, useMemo } from 'react';
import { useLocale } from '../../../../app/locale';
import { Text } from '../../../../components/text';
import { formatDate } from '../../../../utils/datetime';
import type { DeploymentRunWithDeploymentInfo, LogEntry } from '@automattic/api-core';

export const DeploymentLogsEntry = ( {
	entry,
	deployment,
	siteId,
}: {
	entry: LogEntry;
	deployment: DeploymentRunWithDeploymentInfo;
	siteId: number;
} ) => {
	const locale = useLocale();

	const [ detailExpanded, setDetailExpanded ] = useState( false );
	const toggleExpandDetail = () => setDetailExpanded( ( v ) => ! v );

	const commandIdentifier = entry.context?.command.command_identifier;
	const hasDetail = !! commandIdentifier;

	const {
		data: logDetail,
		isLoading,
		isError,
	} = useQuery( {
		...deploymentRunLogDetailQuery(
			siteId,
			deployment.code_deployment_id,
			deployment.id,
			commandIdentifier!
		),
		enabled: detailExpanded && hasDetail && !! commandIdentifier,
	} );

	const detail = useMemo( () => {
		if ( ! logDetail ) {
			return false;
		}

		const { stdout, stderr } = logDetail;

		if ( stdout?.length === 0 && stderr?.length === 0 ) {
			return false;
		}

		return (
			<>
				{ stdout?.join( '\n' ) }
				{ stderr?.join( '\n' ) }
			</>
		);
	}, [ logDetail ] );

	const getDetail = () => {
		if ( detail ) {
			return detail;
		}

		if ( isLoading ) {
			return (
				<Stack gap="sm" align="center" justify="center">
					<Spinner />
				</Stack>
			);
		}

		if ( isError ) {
			return __( 'Failed to fetch logs. Please try again.' );
		}

		return null;
	};

	return (
		<Stack gap="md" align="center" justify="space-between">
			<Stack direction="column" gap="sm">
				<Text
					render={ <code /> }
					className="deployment-logs-entry__text"
					style={ { whiteSpace: 'pre-wrap' } }
				>
					<Text className="deployment-logs-entry__timestamp">
						{ formatDate( new Date( entry.timestamp ), locale, { timeStyle: 'medium' } ) }
					</Text>{ ' ' }
					{ entry.level.toUpperCase() } { entry.message }
					{ hasDetail && (
						<Button
							variant="link"
							className="deployment-logs-entry__text"
							style={ { marginInlineStart: '4px' } }
							onClick={ toggleExpandDetail }
							disabled={ ! hasDetail }
						>
							{ detailExpanded ? __( 'show less' ) : __( 'show more' ) }
						</Button>
					) }
				</Text>
				{ detailExpanded && (
					<Text
						render={ <code /> }
						className="deployment-logs-entry__text"
						style={ { whiteSpace: 'pre-wrap' } }
					>
						{ getDetail() }
					</Text>
				) }
			</Stack>
		</Stack>
	);
};
