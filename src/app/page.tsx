/* eslint-disable react-hooks/exhaustive-deps */

'use client';

import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Plus,
  Play,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

import { getAuthInfoFromBrowserCookie } from '@/lib/auth';
// 客户端收藏 API
import {
  type Favorite,
  clearAllFavorites,
  getAllFavorites,
  getAllPlayRecords,
  subscribeToDataUpdates,
} from '@/lib/db.client';
import { getDoubanCategories } from '@/lib/douban.client';
import { DoubanItem, SearchResult } from '@/lib/types';
import { processImageUrl } from '@/lib/utils';

import CapsuleSwitch from '@/components/CapsuleSwitch';
import ContinueWatching from '@/components/ContinueWatching';
import PageLayout from '@/components/PageLayout';
import PaginatedRow from '@/components/PaginatedRow';
import ScrollableRow from '@/components/ScrollableRow';
import { useSite } from '@/components/SiteProvider';
import VideoCard from '@/components/VideoCard';

const QUICK_LINKS = [
  { label: '电影', href: '/douban?type=movie' },
  { label: '剧集', href: '/douban?type=tv' },
  { label: '综艺', href: '/douban?type=show' },
];

type DoubanTabKey = 'movie' | 'tv' | 'show';
type CategoryKey = DoubanTabKey | 'short';

const PAGE_SIZE = 20;

interface CategoryRowDef {
  key: string;
  title: string;
  desc: string;
  kind: 'movie' | 'tv';
  category: string;
  type: string;
  href: string;
}

// 各分类下要展示的子行（均来自豆瓣官方榜单/类型）
const CATEGORY_ROWS: Record<DoubanTabKey, CategoryRowDef[]> = {
  movie: [
    {
      key: 'movie_new',
      title: '最新上映',
      desc: '刚上线的新片',
      kind: 'movie',
      category: '最新',
      type: '全部',
      href: '/douban?type=movie',
    },
    {
      key: 'movie_top',
      title: '豆瓣高分',
      desc: '评分最高的一批',
      kind: 'movie',
      category: '豆瓣高分',
      type: '全部',
      href: '/douban?type=movie',
    },
    {
      key: 'movie_hidden',
      title: '冷门佳片',
      desc: '知道的人不多，但很好',
      kind: 'movie',
      category: '冷门佳片',
      type: '全部',
      href: '/douban?type=movie',
    },
    {
      key: 'movie_cn',
      title: '华语电影',
      desc: '',
      kind: 'movie',
      category: '热门',
      type: '华语',
      href: '/douban?type=movie',
    },
    {
      key: 'movie_west',
      title: '欧美电影',
      desc: '',
      kind: 'movie',
      category: '热门',
      type: '欧美',
      href: '/douban?type=movie',
    },
    {
      key: 'movie_kr',
      title: '韩国电影',
      desc: '',
      kind: 'movie',
      category: '热门',
      type: '韩国',
      href: '/douban?type=movie',
    },
    {
      key: 'movie_jp',
      title: '日本电影',
      desc: '',
      kind: 'movie',
      category: '热门',
      type: '日本',
      href: '/douban?type=movie',
    },
  ],
  tv: [
    {
      key: 'tv_cn',
      title: '国产剧',
      desc: '',
      kind: 'tv',
      category: 'tv_domestic',
      type: 'tv_domestic',
      href: '/douban?type=tv',
    },
    {
      key: 'tv_us',
      title: '美剧',
      desc: '',
      kind: 'tv',
      category: 'tv_american',
      type: 'tv_american',
      href: '/douban?type=tv',
    },
    {
      key: 'tv_jp',
      title: '日剧',
      desc: '',
      kind: 'tv',
      category: 'tv_japanese',
      type: 'tv_japanese',
      href: '/douban?type=tv',
    },
    {
      key: 'tv_kr',
      title: '韩剧',
      desc: '',
      kind: 'tv',
      category: 'tv_korean',
      type: 'tv_korean',
      href: '/douban?type=tv',
    },
    {
      key: 'tv_anime',
      title: '动漫',
      desc: '',
      kind: 'tv',
      category: 'tv_animation',
      type: 'tv_animation',
      href: '/douban?type=tv',
    },
    {
      key: 'tv_doc',
      title: '纪录片',
      desc: '',
      kind: 'tv',
      category: 'tv_documentary',
      type: 'tv_documentary',
      href: '/douban?type=tv',
    },
  ],
  show: [
    {
      key: 'show_cn',
      title: '国内综艺',
      desc: '',
      kind: 'tv',
      category: 'show_domestic',
      type: 'show_domestic',
      href: '/douban?type=show',
    },
    {
      key: 'show_abroad',
      title: '国外综艺',
      desc: '',
      kind: 'tv',
      category: 'show_foreign',
      type: 'show_foreign',
      href: '/douban?type=show',
    },
    {
      key: 'show_all',
      title: '全部综艺',
      desc: '',
      kind: 'tv',
      category: 'show',
      type: 'show',
      href: '/douban?type=show',
    },
  ],
};

// 按标题去重
function dedupeByTitle(arr: SearchResult[]): SearchResult[] {
  const seen = new Set<string>();
  return arr.filter((item) => {
    const key = item.title.replaceAll(' ', '');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// 按 id 去重（豆瓣分页追加时用）
function dedupeDouban(arr: DoubanItem[]): DoubanItem[] {
  const seen = new Set<string>();
  return arr.filter((item) => {
    const key = String(item.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// 顶部 Hero：搜索 + 热播轮播
function HeroSection({
  items,
  loading,
}: {
  items: DoubanItem[];
  loading: boolean;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    if (items.length < 2) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [items.length]);

  const current = items.length > 0 ? items[index % items.length] : null;
  const poster = current ? processImageUrl(current.poster) : '';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyword.trim();
    if (!trimmed) return;
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <section className='relative mb-6 overflow-hidden rounded-2xl border border-gray-200/60 bg-gray-900 shadow-lg dark:border-gray-700'>
      <div className='absolute inset-0'>
        {poster ? (
          <img
            src={poster}
            alt=''
            referrerPolicy='no-referrer'
            className='h-full w-full scale-110 object-cover opacity-60 blur-2xl'
          />
        ) : (
          <div className='h-full w-full bg-gradient-to-br from-gray-800 via-gray-900 to-black' />
        )}
        <div className='absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/25' />
      </div>

      <div className='relative z-10 flex flex-col gap-6 p-5 sm:p-8 lg:flex-row lg:items-center lg:p-10'>
        <div className='flex-1'>
          <div className='mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-white/85 backdrop-blur'>
            <Sparkles className='h-3.5 w-3.5 text-amber-300' />
            豆瓣热门实时更新 · 想看的都在这里
          </div>

          <h1 className='text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl'>
            Katelya<span className='text-green-400'>TV</span>
          </h1>
          <p className='mt-2 text-sm text-white/70 sm:text-base'>
            一次搜索，聚合全网影视资源
          </p>

          <form onSubmit={handleSearch} className='mt-5 max-w-xl'>
            <div className='flex items-center gap-2 rounded-xl bg-white/95 p-1.5 shadow-xl dark:bg-gray-800/95'>
              <Search className='ml-2 h-5 w-5 shrink-0 text-gray-400' />
              <input
                type='text'
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder='输入片名、演员或关键词'
                className='h-10 min-w-0 flex-1 bg-transparent text-sm text-gray-800 placeholder-gray-400 focus:outline-none dark:text-gray-100'
              />
              <button
                type='submit'
                className='h-10 shrink-0 rounded-lg bg-green-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-green-600 sm:px-5'
              >
                搜索
              </button>
            </div>
          </form>

          <div className='mt-4 flex flex-wrap items-center gap-2'>
            {QUICK_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className='rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs text-white/90 backdrop-blur transition-colors hover:border-green-400/80 hover:bg-green-500/20 sm:text-sm'
              >
                {link.label}
              </Link>
            ))}
            <Link
              href='/search'
              className='rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs text-white/90 backdrop-blur transition-colors hover:border-green-400/80 hover:bg-green-500/20 sm:text-sm'
            >
              全部片库
            </Link>
          </div>
        </div>

        {current && (
          <div className='hidden w-44 shrink-0 sm:block lg:w-52'>
            <div className='relative overflow-hidden rounded-xl shadow-2xl ring-1 ring-white/20'>
              <img
                src={poster}
                alt={current.title}
                referrerPolicy='no-referrer'
                className='aspect-[2/3] w-full object-cover'
              />
              <div className='absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-3'>
                <div className='truncate text-sm font-semibold text-white'>
                  {current.title}
                </div>
                <div className='mt-1 flex items-center gap-2 text-xs text-white/70'>
                  {current.rate && (
                    <span className='rounded bg-amber-400 px-1.5 py-0.5 font-bold text-black'>
                      {current.rate}
                    </span>
                  )}
                  {current.year && <span>{current.year}</span>}
                </div>
              </div>
              <Link
                href={`/play?title=${encodeURIComponent(current.title)}${current.year ? `&year=${current.year}` : ''}&stype=movie`}
                className='absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity hover:opacity-100'
              >
                <span className='rounded-full bg-green-500 p-3 shadow-lg'>
                  <Play className='h-6 w-6 text-white' />
                </span>
              </Link>
            </div>

            <div className='mt-3 flex items-center justify-center gap-2'>
              <button
                aria-label='上一张'
                onClick={() =>
                  setIndex((prev) => (prev - 1 + items.length) % items.length)
                }
                className='rounded-full bg-white/15 p-1 text-white/80 transition-colors hover:bg-white/30'
              >
                <ChevronLeft className='h-4 w-4' />
              </button>
              <div className='flex items-center gap-1.5'>
                {items.map((item, i) => (
                  <button
                    key={`${item.id}-${i}`}
                    aria-label={`第 ${i + 1} 张`}
                    onClick={() => setIndex(i)}
                    className={`h-1.5 rounded-full transition-all ${i === index % items.length ? 'w-4 bg-green-400' : 'w-1.5 bg-white/40'}`}
                  />
                ))}
              </div>
              <button
                aria-label='下一张'
                onClick={() => setIndex((prev) => (prev + 1) % items.length)}
                className='rounded-full bg-white/15 p-1 text-white/80 transition-colors hover:bg-white/30'
              >
                <ChevronRight className='h-4 w-4' />
              </button>
            </div>
          </div>
        )}
      </div>

      {loading && (
        <div className='relative z-10 px-5 pb-4 text-xs text-white/60 sm:px-8'>
          正在加载今日热门榜单…
        </div>
      )}
    </section>
  );
}

// 分区标题
function SectionHeader({
  title,
  href,
  desc,
}: {
  title: string;
  href: string;
  desc?: string;
}) {
  return (
    <div className='mb-3 flex items-end justify-between px-1'>
      <div className='flex items-baseline gap-2'>
        <h2 className='flex items-center gap-2 text-lg font-bold text-gray-800 dark:text-gray-100 sm:text-xl'>
          <span className='inline-block h-4 w-1 rounded-full bg-green-500' />
          {title}
        </h2>
        {desc && (
          <span className='hidden text-xs text-gray-400 dark:text-gray-500 sm:inline'>
            {desc}
          </span>
        )}
      </div>
      <Link
        href={href}
        className='flex items-center text-xs text-gray-500 transition-colors hover:text-green-600 dark:text-gray-400 dark:hover:text-green-400 sm:text-sm'
      >
        全部片单
        <ChevronRight className='ml-0.5 h-4 w-4' />
      </Link>
    </div>
  );
}

// 行尾的「加载更多」卡片
function LoadMoreCard({
  onClick,
  loading,
  exhausted,
  label = '加载更多',
}: {
  onClick?: () => void;
  loading?: boolean;
  exhausted?: boolean;
  label?: string;
}) {
  if (exhausted) return null;

  return (
    <button
      type='button'
      onClick={onClick}
      disabled={loading}
      className='flex aspect-[2/3] w-32 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 text-xs text-gray-500 transition-colors hover:border-green-500 hover:text-green-600 disabled:cursor-wait disabled:opacity-60 dark:border-gray-600 dark:text-gray-400 dark:hover:border-green-500 dark:hover:text-green-400 sm:w-36'
    >
      <Plus className='h-6 w-6' />
      {loading ? '加载中…' : label}
    </button>
  );
}

// 横向滑动的一行豆瓣海报
function HorizontalRow({
  items,
  loading,
  type,
  onLoadMore,
  moreLoading,
  showMore,
}: {
  items: DoubanItem[];
  loading: boolean;
  type: string;
  onLoadMore?: () => void;
  moreLoading?: boolean;
  showMore?: boolean;
}) {
  return (
    <ScrollableRow>
      {loading
        ? Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className='w-32 shrink-0 sm:w-36'>
              <div className='aspect-[2/3] w-full animate-pulse rounded-lg bg-purple-200 dark:bg-purple-800' />
              <div className='mt-2 h-4 w-3/4 animate-pulse rounded bg-purple-200 dark:bg-purple-800' />
            </div>
          ))
        : items.length === 0
          ? (
              <div className='w-full py-8 text-center text-sm text-gray-500 dark:text-gray-400'>
                暂无数据，稍后再试
              </div>
            )
          : [
              ...items.map((item, i) => (
                <div key={`${item.id}-${i}`} className='w-32 shrink-0 sm:w-36'>
                  <VideoCard
                    from='douban'
                    title={item.title}
                    poster={item.poster}
                    douban_id={String(item.id)}
                    rate={item.rate}
                    year={item.year}
                    type={type}
                  />
                </div>
              )),
              showMore ? (
                <LoadMoreCard
                  key='load-more'
                  onClick={onLoadMore}
                  loading={moreLoading}
                />
              ) : null,
            ]}
    </ScrollableRow>
  );
}

// 横向滑动的一行片源结果（短剧用）
function SourceResultRow({
  items,
  loading,
  moreHref,
}: {
  items: SearchResult[];
  loading: boolean;
  moreHref?: string;
}) {
  return (
    <ScrollableRow>
      {loading
        ? Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className='w-32 shrink-0 sm:w-36'>
              <div className='aspect-[2/3] w-full animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700' />
              <div className='mt-2 h-4 w-3/4 animate-pulse rounded bg-gray-200 dark:bg-gray-700' />
            </div>
          ))
        : items.length === 0
          ? (
              <div className='w-full py-8 text-center text-sm text-gray-500 dark:text-gray-400'>
                暂未找到相关片源，稍后再试
              </div>
            )
          : [
              ...items.map((item) => (
                <div
                  key={`${item.source}-${item.id}`}
                  className='w-32 shrink-0 sm:w-36'
                >
                  <VideoCard
                    from='search'
                    id={item.id}
                    title={item.title}
                    poster={item.poster}
                    episodes={item.episodes?.length || 1}
                    source={item.source}
                    source_name={item.source_name}
                    year={item.year}
                    type={(item.episodes?.length || 1) > 1 ? 'tv' : 'movie'}
                  />
                </div>
              )),
              moreHref ? (
                <Link
                  key='more-link'
                  href={moreHref}
                  className='flex aspect-[2/3] w-32 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 text-xs text-gray-500 transition-colors hover:border-green-500 hover:text-green-600 dark:border-gray-600 dark:text-gray-400 dark:hover:border-green-500 dark:hover:text-green-400 sm:w-36'
                >
                  <Search className='h-6 w-6' />
                  去片库搜更多
                </Link>
              ) : null,
            ]}
    </ScrollableRow>
  );
}

function HomeClient() {
  const [activeTab, setActiveTab] = useState<'home' | 'favorites'>('home');
  const [hotMovies, setHotMovies] = useState<DoubanItem[]>([]);
  const [animeItems, setAnimeItems] = useState<DoubanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { announcement } = useSite();

  // 分类浏览
  const [categoryTab, setCategoryTab] = useState<CategoryKey>('movie');
  const [categoryRows, setCategoryRows] = useState<Record<string, DoubanItem[]>>(
    {}
  );
  const [categoryRowLoading, setCategoryRowLoading] = useState<
    Record<string, boolean>
  >({});
  const [categoryRowPage, setCategoryRowPage] = useState<
    Record<string, number>
  >({});
  const [categoryRowHasMore, setCategoryRowHasMore] = useState<
    Record<string, boolean>
  >({});
  const loadedRows = useRef<Set<string>>(new Set());

  // 短剧（走站内片源搜索，惰性加载）
  const [shortRows, setShortRows] = useState<{
    real: SearchResult[];
    ai: SearchResult[];
  }>({ real: [], ai: [] });
  const [shortLoading, setShortLoading] = useState(false);
  const shortLoaded = useRef(false);

  // 分页状态管理（底部动漫海报墙）
  const [animePage, setAnimePage] = useState(0);
  const [loadingMore, setLoadingMore] = useState({ anime: false });
  const [hasMoreData, setHasMoreData] = useState({ anime: true });

  const [showAnnouncement, setShowAnnouncement] = useState(false);

  // 检查公告弹窗状态
  useEffect(() => {
    if (typeof window !== 'undefined' && announcement) {
      const hasSeenAnnouncement = localStorage.getItem('hasSeenAnnouncement');
      if (hasSeenAnnouncement !== announcement) {
        setShowAnnouncement(true);
      } else {
        setShowAnnouncement(Boolean(!hasSeenAnnouncement && announcement));
      }
    }
  }, [announcement]);

  // 收藏夹数据
  type FavoriteItem = {
    id: string;
    source: string;
    title: string;
    poster: string;
    episodes: number;
    source_name: string;
    currentEpisode?: number;
    search_title?: string;
  };

  const [favoriteItems, setFavoriteItems] = useState<FavoriteItem[]>([]);

  // 首屏：热门电影（Hero 轮播）+ 动漫（底部海报墙）
  useEffect(() => {
    const fetchDoubanData = async () => {
      try {
        setLoading(true);
        const [moviesData, animeData] = await Promise.all([
          getDoubanCategories({
            kind: 'movie',
            category: '热门',
            type: '全部',
          }),
          getDoubanCategories({
            kind: 'tv',
            category: 'tv_animation',
            type: 'tv_animation',
          }),
        ]);

        if (moviesData.code === 200) {
          setHotMovies(moviesData.list);
        }
        if (animeData.code === 200) {
          setAnimeItems(animeData.list);
        }
      } catch (error) {
        // 静默处理错误，避免控制台警告
      } finally {
        setLoading(false);
      }
    };

    fetchDoubanData();
  }, []);

  // 按当前分类 Tab 惰性加载豆瓣各行（首屏 20 条）
  useEffect(() => {
    if (categoryTab === 'short') return;
    const defs = CATEGORY_ROWS[categoryTab].filter(
      (def) => !loadedRows.current.has(def.key)
    );
    if (defs.length === 0) return;

    defs.forEach((def) => {
      loadedRows.current.add(def.key);
      setCategoryRowLoading((prev) => ({ ...prev, [def.key]: true }));

      getDoubanCategories({
        kind: def.kind,
        category: def.category,
        type: def.type,
        pageLimit: PAGE_SIZE,
      })
        .then((res) => {
          const list = res.code === 200 ? res.list : [];
          setCategoryRows((prev) => ({ ...prev, [def.key]: list }));
          setCategoryRowPage((prev) => ({ ...prev, [def.key]: 0 }));
          setCategoryRowHasMore((prev) => ({
            ...prev,
            [def.key]: list.length >= PAGE_SIZE,
          }));
        })
        .catch(() => {
          setCategoryRows((prev) => ({ ...prev, [def.key]: [] }));
          setCategoryRowHasMore((prev) => ({ ...prev, [def.key]: false }));
        })
        .finally(() => {
          setCategoryRowLoading((prev) => ({ ...prev, [def.key]: false }));
        });
    });
  }, [categoryTab]);

  // 某一行加载下一页（追加，不重置）
  const loadMoreCategoryRow = (def: CategoryRowDef) => {
    if (categoryRowLoading[def.key]) return;
    if (categoryRowHasMore[def.key] === false) return;

    const nextPage = (categoryRowPage[def.key] || 0) + 1;
    setCategoryRowLoading((prev) => ({ ...prev, [def.key]: true }));

    getDoubanCategories({
      kind: def.kind,
      category: def.category,
      type: def.type,
      pageStart: nextPage * PAGE_SIZE,
      pageLimit: PAGE_SIZE,
    })
      .then((res) => {
        const list = res.code === 200 ? res.list : [];
        if (list.length === 0) {
          setCategoryRowHasMore((prev) => ({ ...prev, [def.key]: false }));
          return;
        }
        setCategoryRows((prev) => ({
          ...prev,
          [def.key]: dedupeDouban([...(prev[def.key] || []), ...list]),
        }));
        setCategoryRowPage((prev) => ({ ...prev, [def.key]: nextPage }));
        setCategoryRowHasMore((prev) => ({
          ...prev,
          [def.key]: list.length >= PAGE_SIZE,
        }));
      })
      .catch(() => {
        setCategoryRowHasMore((prev) => ({ ...prev, [def.key]: false }));
      })
      .finally(() => {
        setCategoryRowLoading((prev) => ({ ...prev, [def.key]: false }));
      });
  };

  // 短剧 Tab：向站内片源检索一次并缓存
  useEffect(() => {
    if (categoryTab !== 'short' || shortLoaded.current) return;
    shortLoaded.current = true;

    const fetchShortDrama = async () => {
      setShortLoading(true);
      try {
        const authInfo = getAuthInfoFromBrowserCookie();
        const headers: HeadersInit = {};
        if (authInfo?.username) {
          headers['Authorization'] = `Bearer ${authInfo.username}`;
        }

        const response = await fetch(
          `/api/search?q=${encodeURIComponent('短剧')}&t=${Date.now()}`,
          { headers }
        );
        const data = await response.json();

        const regular: SearchResult[] =
          data.regular_results || data.results || [];

        const real = dedupeByTitle(
          regular.filter(
            (item) =>
              (item.class || '').includes('短剧') &&
              !(item.class || '').includes('AI')
          )
        ).slice(0, 20);

        const ai = dedupeByTitle(
          regular.filter(
            (item) =>
              (item.class || '') === 'AI短' ||
              (item.class || '').includes('AI短剧')
          )
        ).slice(0, 20);

        setShortRows({ real, ai });
      } catch (error) {
        setShortRows({ real: [], ai: [] });
      } finally {
        setShortLoading(false);
      }
    };

    fetchShortDrama();
  }, [categoryTab]);

  // 加载更多动漫（底部海报墙）
  const loadMoreAnime = async () => {
    if (loadingMore.anime || !hasMoreData.anime) return;

    setLoadingMore((prev) => ({ ...prev, anime: true }));
    try {
      const nextPage = animePage + 1;
      const animeData = await getDoubanCategories({
        kind: 'tv',
        category: 'tv_animation',
        type: 'tv_animation',
        pageStart: nextPage * PAGE_SIZE,
        pageLimit: PAGE_SIZE,
      });

      if (animeData.code === 200 && animeData.list.length > 0) {
        setAnimeItems((prev) =>
          dedupeDouban([...prev, ...animeData.list])
        );
        setAnimePage(nextPage);
        if (animeData.list.length < PAGE_SIZE) {
          setHasMoreData((prev) => ({ ...prev, anime: false }));
        }
      } else {
        setHasMoreData((prev) => ({ ...prev, anime: false }));
      }
    } catch (error) {
      // 静默处理错误
    } finally {
      setLoadingMore((prev) => ({ ...prev, anime: false }));
    }
  };

  // 处理收藏数据更新的函数
  const updateFavoriteItems = async (
    allFavorites: Record<string, Favorite>
  ) => {
    const allPlayRecords = await getAllPlayRecords();

    const sorted = Object.entries(allFavorites)
      .sort(([, a], [, b]) => b.save_time - a.save_time)
      .map(([key, fav]) => {
        const plusIndex = key.indexOf('+');
        const source = key.slice(0, plusIndex);
        const id = key.slice(plusIndex + 1);

        const playRecord = allPlayRecords[key];
        const currentEpisode = playRecord?.index;

        return {
          id,
          source,
          title: fav.title,
          poster: fav.cover,
          episodes: fav.total_episodes,
          source_name: fav.source_name,
          currentEpisode,
          search_title: fav?.search_title,
        } as FavoriteItem;
      });
    setFavoriteItems(sorted);
  };

  useEffect(() => {
    if (activeTab !== 'favorites') return;

    const loadFavorites = async () => {
      const allFavorites = await getAllFavorites();
      await updateFavoriteItems(allFavorites);
    };

    loadFavorites();

    const unsubscribe = subscribeToDataUpdates(
      'favoritesUpdated',
      (newFavorites: Record<string, Favorite>) => {
        updateFavoriteItems(newFavorites);
      }
    );

    return unsubscribe;
  }, [activeTab]);

  const handleCloseAnnouncement = (announcementText: string) => {
    setShowAnnouncement(false);
    localStorage.setItem('hasSeenAnnouncement', announcementText);
  };

  return (
    <PageLayout>
      <div className='overflow-visible px-4 py-4 sm:px-8 sm:py-8 lg:px-12'>
        <div className='mb-5 flex justify-center'>
          <CapsuleSwitch
            options={[
              { label: '首页', value: 'home' },
              { label: '收藏夹', value: 'favorites' },
            ]}
            active={activeTab}
            onChange={(value) => setActiveTab(value as 'home' | 'favorites')}
          />
        </div>

        {activeTab === 'favorites' ? (
          <section className='mb-8'>
            <div className='mb-4 flex items-center justify-between'>
              <h2 className='text-xl font-bold text-gray-800 dark:text-gray-200'>
                我的收藏
              </h2>
              {favoriteItems.length > 0 && (
                <button
                  className='text-sm text-gray-500 transition-colors hover:text-purple-700 dark:text-gray-400 dark:hover:text-purple-300'
                  onClick={async () => {
                    await clearAllFavorites();
                    setFavoriteItems([]);
                  }}
                >
                  清空
                </button>
              )}
            </div>
            <div className='grid grid-cols-3 justify-items-center gap-x-2 gap-y-14 px-0 sm:grid-cols-[repeat(auto-fill,_minmax(11rem,_1fr))] sm:gap-x-6 sm:gap-y-20 sm:px-2 lg:gap-x-8'>
              {favoriteItems.map((item) => (
                <div key={item.id + item.source} className='w-full max-w-44'>
                  <VideoCard
                    query={item.search_title}
                    {...item}
                    from='favorite'
                    type={item.episodes > 1 ? 'tv' : ''}
                  />
                </div>
              ))}
              {favoriteItems.length === 0 && (
                <div className='col-span-full py-8 text-center text-gray-500 dark:text-gray-400'>
                  暂无收藏内容
                </div>
              )}
            </div>
          </section>
        ) : (
          <div className='w-full'>
            <HeroSection items={hotMovies.slice(0, 8)} loading={loading} />
            <ContinueWatching />

            {/* 分类浏览：电影 / 剧集 / 综艺 / 短剧 */}
            <section className='mb-6'>
              <div className='mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
                <div className='flex items-baseline gap-2'>
                  <h2 className='flex items-center gap-2 text-lg font-bold text-gray-800 dark:text-gray-100 sm:text-xl'>
                    <span className='inline-block h-4 w-1 rounded-full bg-green-500' />
                    分类浏览
                  </h2>
                  <span className='text-xs text-gray-400 dark:text-gray-500'>
                    每行滑到底可以继续加载
                  </span>
                </div>
                <div className='self-start sm:self-auto'>
                  <CapsuleSwitch
                    options={[
                      { label: '电影', value: 'movie' },
                      { label: '剧集', value: 'tv' },
                      { label: '综艺', value: 'show' },
                      { label: '短剧', value: 'short' },
                    ]}
                    active={categoryTab}
                    onChange={(value) => setCategoryTab(value as CategoryKey)}
                  />
                </div>
              </div>

              {categoryTab === 'short' ? (
                <div>
                  <div className='mb-4 rounded-xl border border-amber-200/70 bg-amber-50/60 px-3 py-2 text-xs text-amber-700 dark:border-amber-900/40 dark:bg-amber-900/10 dark:text-amber-300'>
                    短剧来自你配置的采集源，不是豆瓣榜单；第一次切换需要检索片源，约 5～10 秒。
                  </div>

                  <div className='mb-6'>
                    <SectionHeader
                      title='短剧热播'
                      desc='一集几分钟的那种'
                      href='/search?q=短剧'
                    />
                    <SourceResultRow
                      items={shortRows.real}
                      loading={shortLoading}
                      moreHref='/search?q=短剧'
                    />
                  </div>

                  <div className='mb-6'>
                    <SectionHeader
                      title='AI 短剧 / 漫剧'
                      desc='AI 生成画风'
                      href='/search?q=短剧'
                    />
                    <SourceResultRow
                      items={shortRows.ai}
                      loading={shortLoading}
                      moreHref='/search?q=短剧'
                    />
                  </div>
                </div>
              ) : (
                <div>
                  {CATEGORY_ROWS[categoryTab].map((def) => {
                    const rowItems = categoryRows[def.key] || [];
                    const rowLoading =
                      rowItems.length === 0 &&
                      (categoryRowLoading[def.key] === undefined ||
                        categoryRowLoading[def.key] === true);

                    return (
                      <div key={def.key} className='mb-6'>
                        <SectionHeader
                          title={def.title}
                          desc={def.desc}
                          href={def.href}
                        />
                        <HorizontalRow
                          items={rowItems}
                          loading={rowLoading}
                          type={def.kind === 'movie' ? 'movie' : 'tv'}
                          onLoadMore={() => loadMoreCategoryRow(def)}
                          moreLoading={!!categoryRowLoading[def.key]}
                          showMore={categoryRowHasMore[def.key] !== false}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 海报墙：动漫 */}
            <section className='mb-8'>
              <div className='mb-3 flex items-center justify-between px-1'>
                <div className='flex items-baseline gap-2'>
                  <h2 className='flex items-center gap-2 text-lg font-bold text-gray-800 dark:text-gray-100 sm:text-xl'>
                    <Flame className='h-5 w-5 text-orange-500' />
                    动漫海报墙
                  </h2>
                  <span className='hidden text-xs text-gray-400 dark:text-gray-500 sm:inline'>
                    番剧、国创、日漫都在这里
                  </span>
                </div>
                <Link
                  href='/douban?type=tv'
                  className='flex items-center text-xs text-gray-500 transition-colors hover:text-green-600 dark:text-gray-400 dark:hover:text-green-400 sm:text-sm'
                >
                  <TrendingUp className='mr-1 h-4 w-4' />
                  查看更多
                </Link>
              </div>
              <PaginatedRow
                itemsPerPage={10}
                onLoadMore={loadMoreAnime}
                hasMoreData={hasMoreData.anime}
                isLoading={loadingMore.anime}
              >
                {loading
                  ? Array.from({ length: 10 }).map((_, index) => (
                      <div key={index} className='w-full'>
                        <div className='relative aspect-[2/3] w-full animate-pulse overflow-hidden rounded-lg bg-purple-200 dark:bg-purple-800'>
                          <div className='absolute inset-0 bg-purple-300 dark:bg-purple-700' />
                        </div>
                        <div className='mt-2 h-4 animate-pulse rounded bg-purple-200 dark:bg-purple-800' />
                      </div>
                    ))
                  : animeItems.map((item, index) => (
                      <div key={`${item.id}-${index}`} className='w-full'>
                        <VideoCard
                          from='douban'
                          title={item.title}
                          poster={item.poster}
                          douban_id={String(item.id)}
                          rate={item.rate}
                          year={item.year}
                          type='tv'
                        />
                      </div>
                    ))}
              </PaginatedRow>
            </section>
          </div>
        )}
      </div>

      {announcement && showAnnouncement && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm transition-opacity duration-300 dark:bg-black/70'>
          <div className='w-full max-w-md transform rounded-xl bg-white p-6 shadow-xl transition-all duration-300 hover:shadow-2xl dark:bg-gray-900'>
            <div className='mb-4 flex items-start justify-between'>
              <h3 className='border-b border-purple-500 pb-1 text-2xl font-bold tracking-tight text-gray-800 dark:text-white'>
                提示
              </h3>
              <button
                onClick={() => handleCloseAnnouncement(announcement)}
                className='text-gray-400 transition-colors hover:text-gray-500 dark:text-gray-500 dark:hover:text-white'
                aria-label='关闭'
              ></button>
            </div>
            <div className='mb-6'>
              <div className='relative mb-4 overflow-hidden rounded-lg bg-purple-50 dark:bg-purple-900/20'>
                <div className='absolute inset-y-0 left-0 w-1.5 bg-purple-500 dark:bg-purple-400' />
                <p className='ml-4 leading-relaxed text-gray-600 dark:text-gray-300'>
                  {announcement}
                </p>
              </div>
            </div>
            <button
              onClick={() => handleCloseAnnouncement(announcement)}
              className='w-full rounded-lg bg-gradient-to-r from-purple-600 to-purple-700 px-4 py-3 font-medium text-white shadow-md transition-all duration-300 hover:from-purple-700 hover:to-purple-800 hover:shadow-lg dark:from-purple-600 dark:to-purple-700 dark:hover:from-purple-700 dark:hover:to-purple-800'
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

export default function Home() {
  return (
    <Suspense>
      <HomeClient />
    </Suspense>
  );
}
