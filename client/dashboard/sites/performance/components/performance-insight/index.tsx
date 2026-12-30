import { odieAssistantPerformanceProfilerQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalSpacer as Spacer, Button, Modal } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataForm } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { thumbsUp, thumbsDown } from '@wordpress/icons';
import { Badge, Link, Stack } from '@wordpress/ui';
import { useState } from 'react';
import Markdown from 'react-markdown';
import { useAnalytics } from '../../../../app/analytics';
import { useLocale } from '../../../../app/locale';
import { ButtonStack } from '../../../../components/button-stack';
import { Notice, NoticeActionLink } from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { VIEWPORT_BREAKPOINTS } from '../../constants';
import useLoadingSteps from '../../hooks/use-loading-steps';
import LLMNotice from './llm-notice';
import PerformanceInsightTable from './performance-insight-table';
import type { DeviceToggleType } from '../../types';
import type {
	SitePerformanceReport,
	PerformanceMetricAudit,
	PerformanceMetricAuditDetails,
} from '@automattic/api-core';
import './style.scss';

export const PerformanceInsightTitle = ( {
	insight,
	index,
	isHightImpact,
}: {
	insight: PerformanceMetricAudit;
	index: number;
	isHightImpact: boolean;
} ) => {
	const isMediumScreen = useViewportMatch( VIEWPORT_BREAKPOINTS.medium, '<' );
	const isSmallScreen = useViewportMatch( VIEWPORT_BREAKPOINTS.small, '<' );
	const intent = insight.type === 'fail' ? 'error' : 'warning';

	return (
		<Stack
			direction={ isSmallScreen ? 'column' : 'row' }
			gap="sm"
			align={ isSmallScreen ? 'flex-start' : 'center' }
			justify="center"
			style={ {
				minHeight: isMediumScreen ? '40px' : 'auto',
				width: isSmallScreen ? undefined : '100%',
			} }
		>
			<Stack
				gap="sm"
				align={ isMediumScreen ? 'flex-start' : 'center' }
				justify="flex-start"
				style={ { width: '100%', minWidth: 0 } }
			>
				<Text variant="heading-lg" tone={ intent } style={ { flexShrink: 0 } }>
					{ index }
				</Text>
				<Stack
					direction={ isMediumScreen ? 'column' : 'row' }
					gap="sm"
					align={ isMediumScreen ? 'flex-start' : 'center' }
					justify="flex-start"
					style={ { width: isMediumScreen ? undefined : '100%', minWidth: 0 } }
				>
					<Text variant="heading-md" style={ { minWidth: 0 } }>
						{ insight.title }
					</Text>
					{ insight.displayValue && (
						<>
							{ ! isMediumScreen && (
								<Text variant="heading-md" style={ { minWidth: 0 } }>
									&nbsp;&minus;&nbsp;
								</Text>
							) }
							<Text variant="heading-md" tone={ intent } style={ { minWidth: 0 } }>
								{ insight.displayValue }
							</Text>
						</>
					) }
				</Stack>
			</Stack>
			{ isHightImpact && (
				<Badge intent="high" style={ { flexShrink: 0, marginInlineStart: '16px' } }>
					{ __( 'High impact' ) }
				</Badge>
			) }
		</Stack>
	);
};

const PerformanceInsightLoading = () => {
	const { steps, step } = useLoadingSteps( {
		steps: [
			__( 'Generating a personalized solution for your site using AI…' ),
			__( 'Writing instructions…' ),
			__( 'This is taking a little longer than I thought…' ),
			__( 'Stick with me…' ),
		],
	} );

	return <LLMNotice isLoading>{ steps[ step ] }</LLMNotice>;
};

const PerformanceInsightTip = () => {
	return (
		<div style={ { minWidth: '300px' } }>
			<Notice
				title={ __( 'Did you know' ) }
				actions={
					<NoticeActionLink
						href="https://wordpress.com/plugins/jetpack-boost"
						openInNewTab
						rel="noopener noreferrer"
					>
						{ __( 'Get Jetpack Boost' ) }
					</NoticeActionLink>
				}
			>
				{ __(
					'Jetpack Boost automatically optimizes images and delivers them using a Global CDN to ensure they load lightning fast.'
				) }
			</Notice>
		</div>
	);
};

const PerformanceInsightFeedback = ( { chatId, hash }: { chatId: string; hash: string } ) => {
	const { recordTracksEvent } = useAnalytics();
	const [ isSent, setIsSent ] = useState( false );
	const [ isFeedbackModalOpen, setIsFeedbackModalOpen ] = useState( false );
	const [ formData, setFormData ] = useState( {
		userFeedback: '',
	} );

	const handleSubmit = ( rating: 'good' | 'bad', userFeedback?: string ) => {
		recordTracksEvent( 'calypso_dashboard_performance_profiler_llm_feedback_click', {
			chat_id: chatId,
			version: 'logged-in',
			hash,
			rating,
			...( userFeedback && { user_feedback: userFeedback } ),
		} );

		setIsSent( true );
	};

	const handleCloseFeedbackModal = () => setIsFeedbackModalOpen( false );

	const renderActions = () => {
		if ( isSent ) {
			return <Text>{ __( 'Thanks for the feedback!' ) }</Text>;
		}

		return (
			<Stack gap="sm" align="center" justify="space-between" wrap="wrap">
				<Text>{ __( 'How did we do?' ) }</Text>
				<Button
					icon={ thumbsUp }
					iconSize={ 16 }
					size="compact"
					style={ { padding: '2px', color: 'var(--dashboard__foreground-color-success)' } }
					onClick={ () => handleSubmit( 'good' ) }
				>
					{ __( 'Good, it‘s helpful' ) }
				</Button>
				<Button
					icon={ thumbsDown }
					iconSize={ 16 }
					size="compact"
					style={ { padding: '2px', color: 'var(--dashboard__foreground-color-error)' } }
					onClick={ () => setIsFeedbackModalOpen( true ) }
				>
					{ __( 'Not helpful' ) }
				</Button>
				{ isFeedbackModalOpen && (
					<Modal
						title={ __( 'Tell us more about your experience' ) }
						size="medium"
						onRequestClose={ handleCloseFeedbackModal }
					>
						<form onSubmit={ () => handleSubmit( 'bad', formData.userFeedback ) }>
							<Stack direction="column" gap="xl">
								<DataForm< { userFeedback: string } >
									data={ formData }
									fields={ [
										{
											id: 'userFeedback',
											label: __( 'Feedback' ),
											type: 'text',
											Edit: 'textarea',
										},
									] }
									form={ { layout: { type: 'regular' as const }, fields: [ 'userFeedback' ] } }
									onChange={ ( edits: Partial< { userFeedback: string } > ) => {
										setFormData( ( data ) => ( { ...data, ...edits } ) );
									} }
								/>
								<ButtonStack justify="flex-end">
									<Button
										__next40pxDefaultSize
										variant="tertiary"
										onClick={ handleCloseFeedbackModal }
									>
										{ __( 'Cancel' ) }
									</Button>
									<Button __next40pxDefaultSize variant="primary" type="submit">
										{ __( 'Submit' ) }
									</Button>
								</ButtonStack>
							</Stack>
						</form>
					</Modal>
				) }
			</Stack>
		);
	};

	return <LLMNotice actions={ renderActions() }>{ __( 'Generated with AI' ) }</LLMNotice>;
};

const PerformanceInsightDetail = ( {
	details,
	fullPageScreenshot,
}: {
	details: PerformanceMetricAuditDetails;
	fullPageScreenshot: SitePerformanceReport[ 'fullPageScreenshot' ];
} ) => {
	if ( details.type === 'table' || details.type === 'opportunity' ) {
		return (
			<PerformanceInsightTable details={ details } fullPageScreenshot={ fullPageScreenshot } />
		);
	}

	if ( details.type === 'list' ) {
		const tables = details.items ?? [];

		return tables.map( ( item, index ) => (
			<PerformanceInsightTable
				key={ index }
				details={ item as unknown as PerformanceMetricAuditDetails }
				fullPageScreenshot={ fullPageScreenshot }
			/>
		) );
	}

	if ( details.type === 'criticalrequestchain' ) {
		// TODO: We should render the insight tree but I cannot find any sample data...
		return null;
	}

	return null;
};

export const PerformanceInsight = ( {
	device,
	insight,
	fullPageScreenshot,
	isWpcom,
	hash,
	showTip,
}: {
	device: DeviceToggleType;
	insight: PerformanceMetricAudit;
	fullPageScreenshot: SitePerformanceReport[ 'fullPageScreenshot' ];
	isWpcom: boolean;
	hash: string;
	showTip: boolean;
} ) => {
	const locale = useLocale();
	const isDesktop = useViewportMatch( VIEWPORT_BREAKPOINTS.desktop );
	const { data: llmAnswer, isError } = useQuery( {
		...odieAssistantPerformanceProfilerQuery( {
			hash,
			insight,
			isWpcom,
			locale,
			device,
		} ),
		enabled: !! insight,
	} );

	if ( isError ) {
		return (
			<Notice variant="error" title={ __( 'Error' ) }>
				{ __( 'An error occurred while generating this insight. Please try again later.' ) }
			</Notice>
		);
	}

	return (
		<Stack direction="column" gap="lg" style={ { padding: '0 16px' } }>
			{ llmAnswer ? (
				<>
					<Stack
						gap="lg"
						align="flex-start"
						style={ { flexWrap: isDesktop ? 'nowrap' : 'wrap-reverse' } }
					>
						<div className="performance-insight__markdown">
							<Markdown
								components={ {
									a( props ) {
										return <Link openInNewTab { ...props } />;
									},
								} }
							>
								{ llmAnswer.messages }
							</Markdown>
						</div>
						{ showTip && <PerformanceInsightTip /> }
					</Stack>
					<PerformanceInsightFeedback chatId={ llmAnswer.chatId } hash={ hash } />
					{ insight.details?.type && (
						<>
							<Spacer marginBottom={ 0 } />
							<PerformanceInsightDetail
								details={ insight.details }
								fullPageScreenshot={ fullPageScreenshot }
							/>
						</>
					) }
				</>
			) : (
				<PerformanceInsightLoading />
			) }
		</Stack>
	);
};
