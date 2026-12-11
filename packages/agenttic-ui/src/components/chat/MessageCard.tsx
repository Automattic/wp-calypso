import { ChevronRightIcon } from '../icons/ChevronRightIcon';
import { ExternalIcon } from '../icons/ExternalIcon';
import styles from './MessageCard.module.css';

interface MessageCardLink {
	label: string;
	href: string;
	/** Runs before the link opens, for example to record the click. */
	onClick?: () => void;
}

interface MessageCardProps {
	title: string;
	description?: string;
	url?: string;
	/** Runs before the link opens, for example to record the click. */
	onClick?: () => void;
	/** Links shown below the description, in place of `url`. */
	links?: MessageCardLink[];
}

export function MessageCard( { title, description, url, onClick, links }: MessageCardProps ) {
	if ( links?.length ) {
		return (
			<div className={ `${ styles.card } ${ styles.withLinks }` }>
				<div className={ styles.content }>
					<div className={ styles.title }>{ title }</div>
					{ description && <p className={ styles.description }>{ description }</p> }
					<div className={ styles.links }>
						{ links.map( ( link ) => (
							<a
								key={ link.label }
								href={ link.href }
								className={ styles.link }
								target="_blank"
								rel="noopener noreferrer"
								onClick={ link.onClick }
							>
								{ link.label }
								<ExternalIcon className={ styles.linkIcon } size={ 16 } />
							</a>
						) ) }
					</div>
				</div>
			</div>
		);
	}

	const content = (
		<>
			<div className={ styles.content }>
				<div className={ styles.title }>{ title }</div>
				{ description && <p className={ styles.description }>{ description }</p> }
			</div>
			{ url && <ChevronRightIcon className={ styles.chevron } /> }
		</>
	);

	if ( url ) {
		return (
			<a
				href={ url }
				className={ styles.card }
				target="_blank"
				rel="noopener noreferrer"
				onClick={ onClick }
			>
				{ content }
			</a>
		);
	}

	return <div className={ styles.card }>{ content }</div>;
}
