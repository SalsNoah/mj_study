import { reportEndpoint } from '@/features/naga/reportEndpoint';
import { NavLink } from 'react-router-dom';

const items: Array<{ to: string; label: string; end?: boolean }> = [
  { to: '/', label: '作成', end: true },
  { to: '/library', label: '学習帳' },
  { to: '/test', label: 'テスト' },
  { to: '/materials', label: '学習教材' },
  { to: '/topics/naga', label: 'NAGA' },
  { to: '/records', label: '記録帳' },
  { to: '/settings', label: '設定' },
];

export function BottomNav() {
  const hasNaga = Boolean(reportEndpoint());
  const visibleItems = hasNaga ? items : items.filter(item => item.to !== '/topics/naga');
  return (
    <nav className={hasNaga ? "bottom-nav bottom-nav--naga" : "bottom-nav bottom-nav--materials"} aria-label="メインナビ">
      {visibleItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          aria-label={item.label}
          className={({ isActive }) =>
            `bottom-nav__item${isActive ? ' is-active' : ''}`
          }
        >
          <span className="bottom-nav__label">{!hasNaga && item.to === '/materials' ? <><span className="bottom-nav__word">学習</span><wbr /><span className="bottom-nav__word">教材</span></> : item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
