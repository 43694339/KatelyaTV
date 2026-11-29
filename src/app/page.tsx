/* eslint-disable react-hooks/exhaustive-deps */

'use client';

import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Play,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

// 客户端收藏 API
import {
  type Favorite,
  clearAllFavorites,
  getAllFavorites,
  getAllPlayRecords,
  subscribeToDataUpdates,
} from '@/lib/db.client';
import { getDoubanCategories } from '@/lib/douban.client';
import { DoubanItem } from '@/lib/types';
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
      {/* 背景：当前轮播海报模糊放大 + 渐变遮罩 */}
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
        {/* 左侧：标题 + 搜索 + 快捷入口 */}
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

        {/* 右侧：轮播海报 */}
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

            {/* 轮播指示 + 手动切换 */}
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
function SectionHeader({ title, href }: { title: string; href: string }) {
  return (
    <div className='mb-3 flex items-center justify-between px-1'>
      <h2 className='flex items-center gap-2 text-lg font-bold text-gray-800 dark:text-gray-100 sm:text-xl'>
        <span className='inline-block h-4 w-1 rounded-full bg-green-500' />
        {title}
      </h2>
      <Link
        href={href}
        className='flex items-center text-xs text-gray-500 transition-colors hover:text-green-600 dark:text-gray-400 dark:hover:text-green-400 sm:text-sm'
      >
        查看更多
        <ChevronRight className='ml-0.5 h-4 w-4' />
      </Link>
    </div>
  );
}

// 横向滑动的一行海报
function HorizontalRow({
  items,
  loading,
  type,
}: {
  items: DoubanItem[];
  loading: boolean;
  type: string;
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
          : items.map((item, i) => (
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
            ))}
    </ScrollableRow>
  );
}

function HomeClient() {
  const [activeTab, setActiveTab] = useState<'home' | 'favorites'>('home');
  const [hotMovies, setHotMovies] = useState<DoubanItem[]>([]);
  const [hotTvShows, setHotTvShows] = useState<DoubanItem[]>([]);
  const [hotVarietyShows, setHotVarietyShows] = useState<DoubanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { announcement } = useSite();

  // 分页状态管理
  const [moviePage, setMoviePage] = useState(0);
  const [tvShowPage, setTvShowPage] = useState(0);
  const [varietyShowPage, setVarietyShowPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState({
    movies: false,
    tvShows: false,
    varietyShows: false,
  });
  const [hasMoreData, setHasMoreData] = useState({
    movies: true,
    tvShows: true,
    varietyShows: true,
  });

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

  useEffect(() => {
    const fetchDoubanData = async () => {
      try {
        setLoading(true);

        // 并行获取热门电影、热门剧集和热门综艺
        const [moviesData, tvShowsData, varietyShowsData] = await Promise.all([
          getDoubanCategories({
            kind: 'movie',
            category: '热门',
            type: '全部',
          }),
          getDoubanCategories({ kind: 'tv', category: 'tv', type: 'tv' }),
          getDoubanCategories({ kind: 'tv', category: 'show', type: 'show' }),
        ]);

        if (moviesData.code === 200) {
          setHotMovies(moviesData.list);
        }

        if (tvShowsData.code === 200) {
          setHotTvShows(tvShowsData.list);
        }

        if (varietyShowsData.code === 200) {
          setHotVarietyShows(varietyShowsData.list);
        }
      } catch (error) {
        // 静默处理错误，避免控制台警告
      } finally {
        setLoading(false);
      }
    };

    fetchDoubanData();
  }, []);

  // 加载更多电影
  const loadMoreMovies = async () => {
    if (loadingMore.movies || !hasMoreData.movies) return;

    setLoadingMore((prev) => ({ ...prev, movies: true }));
    try {
      const nextPage = moviePage + 1;
      const moviesData = await getDoubanCategories({
        kind: 'movie',
        category: '热门',
        type: '全部',
        pageStart: nextPage * 20,
        pageLimit: 20,
      });

      if (moviesData.code === 200 && moviesData.list.length > 0) {
        setHotMovies((prev) => [...prev, ...moviesData.list]);
        setMoviePage(nextPage);
        // 如果返回的数据少于请求的数量，说明没有更多数据了
        if (moviesData.list.length < 20) {
          setHasMoreData((prev) => ({ ...prev, movies: false }));
        }
      } else {
        setHasMoreData((prev) => ({ ...prev, movies: false }));
      }
    } catch (error) {
      // 静默处理错误
    } finally {
      setLoadingMore((prev) => ({ ...prev, movies: false }));
    }
  };

  // 加载更多剧集
  const loadMoreTvShows = async () => {
    if (loadingMore.tvShows || !hasMoreData.tvShows) return;

    setLoadingMore((prev) => ({ ...prev, tvShows: true }));
    try {
      const nextPage = tvShowPage + 1;
      const tvShowsData = await getDoubanCategories({
        kind: 'tv',
        category: 'tv',
        type: 'tv',
        pageStart: nextPage * 20,
        pageLimit: 20,
      });

      if (tvShowsData.code === 200 && tvShowsData.list.length > 0) {
        setHotTvShows((prev) => [...prev, ...tvShowsData.list]);
        setTvShowPage(nextPage);
        if (tvShowsData.list.length < 20) {
          setHasMoreData((prev) => ({ ...prev, tvShows: false }));
        }
      } else {
        setHasMoreData((prev) => ({ ...prev, tvShows: false }));
      }
    } catch (error) {
      // 静默处理错误
    } finally {
      setLoadingMore((prev) => ({ ...prev, tvShows: false }));
    }
  };

  // 加载更多综艺
  const loadMoreVarietyShows = async () => {
    if (loadingMore.varietyShows || !hasMoreData.varietyShows) return;

    setLoadingMore((prev) => ({ ...prev, varietyShows: true }));
    try {
      const nextPage = varietyShowPage + 1;
      const varietyShowsData = await getDoubanCategories({
        kind: 'tv',
        category: 'show',
        type: 'show',
        pageStart: nextPage * 20,
        pageLimit: 20,
      });

      if (varietyShowsData.code === 200 && varietyShowsData.list.length > 0) {
        setHotVarietyShows((prev) => [...prev, ...varietyShowsData.list]);
        setVarietyShowPage(nextPage);
        if (varietyShowsData.list.length < 20) {
          setHasMoreData((prev) => ({ ...prev, varietyShows: false }));
        }
      } else {
        setHasMoreData((prev) => ({ ...prev, varietyShows: false }));
      }
    } catch (error) {
      // 静默处理错误
    } finally {
      setLoadingMore((prev) => ({ ...prev, varietyShows: false }));
    }
  };

  // 处理收藏数据更新的函数
  const updateFavoriteItems = async (
    allFavorites: Record<string, Favorite>
  ) => {
    const allPlayRecords = await getAllPlayRecords();

    // 根据保存时间排序（从近到远）
    const sorted = Object.entries(allFavorites)
      .sort(([, a], [, b]) => b.save_time - a.save_time)
      .map(([key, fav]) => {
        const plusIndex = key.indexOf('+');
        const source = key.slice(0, plusIndex);
        const id = key.slice(plusIndex + 1);

        // 查找对应的播放记录，获取当前集数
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

  // 当切换到收藏夹时加载收藏数据
  useEffect(() => {
    if (activeTab !== 'favorites') return;

    const loadFavorites = async () => {
      const allFavorites = await getAllFavorites();
      await updateFavoriteItems(allFavorites);
    };

    loadFavorites();

    // 监听收藏更新事件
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
    localStorage.setItem('hasSeenAnnouncement', announcementText); // 记录已查看弹窗
  };

  return (
    <PageLayout>
      <div className='px-4 py-4 sm:px-8 sm:py-8 lg:px-12 overflow-visible'>
        {/* 顶部 Tab 切换 */}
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
          // 收藏夹视图
          <section className='mb-8'>
            <div className='mb-4 flex items-center justify-between'>
              <h2 className='text-xl font-bold text-gray-800 dark:text-gray-200'>
                我的收藏
              </h2>
              {favoriteItems.length > 0 && (
                <button
                  className='text-sm text-gray-500 hover:text-purple-700 dark:text-gray-400 dark:hover:text-purple-300 transition-colors'
                  onClick={async () => {
                    await clearAllFavorites();
                    setFavoriteItems([]);
                  }}
                >
                  清空
                </button>
              )}
            </div>
            <div className='grid grid-cols-3 gap-x-2 gap-y-14 sm:gap-y-20 px-0 sm:px-2 sm:grid-cols-[repeat(auto-fill,_minmax(11rem,_1fr))] sm:gap-x-6 lg:gap-x-8 justify-items-center'>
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
                <div className='col-span-full text-center text-gray-500 py-8 dark:text-gray-400'>
                  暂无收藏内容
                </div>
              )}
            </div>
          </section>
        ) : (
          // 首页视图
          <div className='w-full'>
            {/* Hero：搜索 + 热播轮播 */}
            <HeroSection items={hotMovies.slice(0, 8)} loading={loading} />

            {/* 继续观看 */}
            <ContinueWatching />

            {/* 分类横滑：热门电影 */}
            <section className='mb-8'>
              <SectionHeader title='热门电影' href='/douban?type=movie' />
              <HorizontalRow
                items={hotMovies.slice(0, 20)}
                loading={loading}
                type='movie'
              />
            </section>

            {/* 分类横滑：热门剧集 */}
            <section className='mb-8'>
              <SectionHeader title='热门剧集' href='/douban?type=tv' />
              <HorizontalRow
                items={hotTvShows.slice(0, 20)}
                loading={loading}
                type='tv'
              />
            </section>

            {/* 分类横滑：热门综艺 */}
            <section className='mb-8'>
              <SectionHeader title='热门综艺' href='/douban?type=show' />
              <HorizontalRow
                items={hotVarietyShows.slice(0, 20)}
                loading={loading}
                type='show'
              />
            </section>

            {/* 海报墙：可换一换 / 加载更多 */}
            <section className='mb-8'>
              <div className='mb-3 flex items-center justify-between px-1'>
                <h2 className='flex items-center gap-2 text-lg font-bold text-gray-800 dark:text-gray-100 sm:text-xl'>
                  <Flame className='h-5 w-5 text-orange-500' />
                  更多热门电影
                </h2>
                <Link
                  href='/douban?type=movie'
                  className='flex items-center text-xs text-gray-500 transition-colors hover:text-green-600 dark:text-gray-400 dark:hover:text-green-400 sm:text-sm'
                >
                  <TrendingUp className='mr-1 h-4 w-4' />
                  查看更多
                </Link>
              </div>
              <PaginatedRow
                itemsPerPage={10}
                onLoadMore={loadMoreMovies}
                hasMoreData={hasMoreData.movies}
                isLoading={loadingMore.movies}
              >
                {loading
                  ? Array.from({ length: 10 }).map((_, index) => (
                      <div key={index} className='w-full'>
                        <div className='relative aspect-[2/3] w-full overflow-hidden rounded-lg bg-purple-200 animate-pulse dark:bg-purple-800'>
                          <div className='absolute inset-0 bg-purple-300 dark:bg-purple-700' />
                        </div>
                        <div className='mt-2 h-4 bg-purple-200 rounded animate-pulse dark:bg-purple-800' />
                      </div>
                    ))
                  : hotMovies.map((movie, index) => (
                      <div key={`${movie.id}-${index}`} className='w-full'>
                        <VideoCard
                          from='douban'
                          title={movie.title}
                          poster={movie.poster}
                          douban_id={String(movie.id)}
                          rate={movie.rate}
                          year={movie.year}
                          type='movie'
                        />
                      </div>
                    ))}
              </PaginatedRow>
            </section>
          </div>
        )}
      </div>

      {announcement && showAnnouncement && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm dark:bg-black/70 p-4 transition-opacity duration-300'>
          <div className='w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-gray-900 transform transition-all duration-300 hover:shadow-2xl'>
            <div className='flex justify-between items-start mb-4'>
              <h3 className='text-2xl font-bold tracking-tight text-gray-800 dark:text-white border-b border-purple-500 pb-1'>
                提示
              </h3>
              <button
                onClick={() => handleCloseAnnouncement(announcement)}
                className='text-gray-400 hover:text-gray-500 dark:text-gray-500 dark:hover:text-white transition-colors'
                aria-label='关闭'
              ></button>
            </div>
            <div className='mb-6'>
              <div className='relative overflow-hidden rounded-lg mb-4 bg-purple-50 dark:bg-purple-900/20'>
                <div className='absolute inset-y-0 left-0 w-1.5 bg-purple-500 dark:bg-purple-400' />
                <p className='ml-4 text-gray-600 dark:text-gray-300 leading-relaxed'>
                  {announcement}
                </p>
              </div>
            </div>
            <button
              onClick={() => handleCloseAnnouncement(announcement)}
              className='w-full rounded-lg bg-gradient-to-r from-purple-600 to-purple-700 px-4 py-3 text-white font-medium shadow-md hover:shadow-lg hover:from-purple-700 hover:to-purple-800 dark:from-purple-600 dark:to-purple-700 dark:hover:from-purple-700 dark:hover:to-purple-800 transition-all duration-300'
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
