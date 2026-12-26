import { Outlet, ScrollRestoration, type RouteObject } from 'react-router'
import { DataProvider } from '@/data'
import { Count } from '@/screens/count/Count'
import { OrderProvider } from '@/screens/count/order'
import { Frame } from '@/ui/Frame'
import { Crash } from './Crash'
import { NeedShed } from './NeedShed'
import { NotFound } from './NotFound'
import { UpdateProvider } from './UpdateProvider'

const Root = () => (
  <DataProvider>
    <UpdateProvider>
      <OrderProvider>
        <Outlet />
        <ScrollRestoration />
      </OrderProvider>
    </UpdateProvider>
  </DataProvider>
)

const WithMenu = () => (
  <Frame>
    <Outlet />
  </Frame>
)

/** Every address of the app. Counting is there at once; the other pages are loaded when they are opened. */
export const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <Crash />,
    // The green of the page is all there is to see for a blink.
    hydrateFallbackElement: <></>,
    children: [
      {
        element: <NeedShed />,
        children: [
          { index: true, element: <Count /> },
          {
            element: <WithMenu />,
            children: [
              {
                path: 'today',
                lazy: async () => ({ Component: (await import('@/screens/today/TodayPage')).TodayPage }),
              },
              {
                path: 'history',
                lazy: async () => ({ Component: (await import('@/screens/history/HistoryPage')).HistoryPage }),
              },
              {
                path: 'history/:day',
                lazy: async () => ({ Component: (await import('@/screens/history/DayPage')).DayPage }),
              },
              {
                path: 'shed',
                lazy: async () => ({ Component: (await import('@/screens/shed/ShedPage')).ShedPage }),
              },
            ],
          },
        ],
      },
      {
        path: 'new-shed',
        lazy: async () => ({ Component: (await import('@/screens/shed/NewShedPage')).NewShedPage }),
      },
      {
        path: 'join/:token',
        lazy: async () => ({ Component: (await import('@/screens/shed/JoinPage')).JoinPage }),
      },
      {
        path: 'sign-in',
        lazy: async () => ({ Component: (await import('@/screens/account/SignInPage')).SignInPage }),
      },
      {
        path: 'sign-up',
        lazy: async () => ({ Component: (await import('@/screens/account/SignUpPage')).SignUpPage }),
      },
      {
        path: 'forgot',
        lazy: async () => ({ Component: (await import('@/screens/account/ForgotPage')).ForgotPage }),
      },
      {
        path: 'reset',
        lazy: async () => ({ Component: (await import('@/screens/account/ResetPage')).ResetPage }),
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]
