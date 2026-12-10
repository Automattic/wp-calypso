import { Modal } from '@wordpress/components';
import { createContext, useContext, useLayoutEffect } from 'react';
import type { ComponentProps } from 'react';

export const ModalHostContext = createContext< {
	isReady: boolean;
	open: () => void;
	close: () => void;
} | null >( null );

export default function NotificationModal( props: ComponentProps< typeof Modal > ) {
	const host = useContext( ModalHostContext );
	const open = host?.open;
	const close = host?.close;

	useLayoutEffect( () => {
		open?.();
		return close;
	}, [ open, close ] );

	return ! host || host.isReady ? <Modal { ...props } /> : null;
}
