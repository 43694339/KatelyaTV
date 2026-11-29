/* eslint-disable no-console,react-hooks/exhaustive-deps */

'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getDoubanCategories } from '@/lib/douban.client';
import { DoubanItem } from '@/lib/types';

import CapsuleSwitch from '@/components/CapsuleSwitch';
import DoubanCardSkeleton from '@/components/DoubanCardSkeleton';
import DoubanSelector from '@/components/DoubanSelector';
import PageLayout from '@/components/PageLayout';
import VideoCard from '@/components/VideoCard';

const PAGE_SIZE = 25;

// 豆瓣精选（recent_hot）每个分类约 40~50 条就到底了，深度片库改用「选片」接口
const DEEP_SORTS = [
  { label: '高分优先', value: 'S' },
  { label: '首播时间', value: 'R' },
  { label: '近期热度', value: 'U' },
  { label: '综合排序', value: 'T' },
];

// 站内分类 → 豆瓣标签
const TV_TAG_MAP: Record<string, string> = {
  tv: '',
  tv_domestic: '国产剧',
  tv_american: '欧美',
  tv_japanese: '日剧',
  tv_korean: '韩剧',
  tv_animation: '动画',
  tv_documentary: '纪录片',
  show: '综艺',
  show_domestic: '综艺',
  show_foreign: '综艺',
};

const MOVIE_REGION_TAG: Record<string, string> = {
  '全部': '',
  '华语': '华语',
  '欧美': '欧美',
  '韩国': '韩国',
  '日本': '日本',
};

function dedupeById(list: DoubanItem[]): DoubanItem[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    const key = String(item.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function DoubanPageClient() {
  const searchParams = useSearchParams();
  const [doubanData, setDoubanData] = useState<DoubanItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectorsReady, setSelectorsReady] = useState(false);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadingRef = useRef<HTMLDivElement>(null);
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dataRef = useRef<DoubanItem[]>([]);

  // 数据源：豆瓣精选 / 深度片库
  const [mode, setMode] = useState<'hot' | 'deep'>('hot');
  const [deepSort, setDeepSort] = useState<'T' | 'S' | 'R' | 'U'>('S');

  const type = searchParams.get('type') || 'movie';

  // 选择器状态 - 完全独立，不依赖URL参数
  const [primarySelection, setPrimarySelection] = useState<string>(() => {
    return type === 'movie' ? '热门' : '';
  });
  const [secondarySelection, setSecondarySelection] = useState<string>(() => {
    if (type === 'movie') return '全部';
    if (type === 'tv') return 'tv';
    if (type === 'show') return 'show';
    return '全部';
  });

  // 初始化时标记选择器为准备好状态
  useEffect(() => {
    const timer = setTimeout(() => {
      setSelectorsReady(true);
    }, 50);

    return () => clearTimeout(timer);
  }, []);

  // type 变化时立即重置 selectorsReady（最高优先级）
  useEffect(() => {
    setSelectorsReady(false);
    setLoading(true);
  }, [type]);

  // 当 type 变化时重置选择器状态
  useEffect(() => {
    if (type === 'movie') {
      setPrimarySelection('热门');
      setSecondarySelection('全部');
    } else if (type === 'tv') {
      setPrimarySelection('');
      setSecondarySelection('tv');
    } else if (type === 'show') {
      setPrimarySelection('');
      setSecondarySelection('show');
    } else {
      setPrimarySelection('');
      setSecondarySelection('全部');
    }

    const timer = setTimeout(() => {
      setSelectorsReady(true);
    }, 50);

    return () => clearTimeout(timer);
  }, [type]);

  // 生成骨架屏数据
  const skeletonData = Array.from({ length: 25 }, (_, index) => index);

  // 生成精选接口（recent_hot）请求参数
  const getRequestParams = useCallback(
    (pageStart: number) => {
      if (type === 'tv' || type === 'show') {
        return {
          kind: 'tv' as const,
          category: type,
          type: secondarySelection,
          pageLimit: PAGE_SIZE,
          pageStart,
        };
      }

      return {
        kind: type as 'tv' | 'movie',
        category: primarySelection,
        type: secondarySelection,
        pageLimit: PAGE_SIZE,
        pageStart,
      };
    },
    [type, primarySelection, secondarySelection]
  );

  // 当前选择对应的豆瓣标签
  const getDeepTag = useCallback(() => {
    if (type === 'movie') {
      return MOVIE_REGION_TAG[secondarySelection] ?? '';
    }
    return TV_TAG_MAP[secondarySelection] ?? '';
  }, [type, secondarySelection]);

  const kindParam = type === 'movie' ? 'movie' : 'tv';

  // 统一取数：精选 或 深度片库
  const fetchList = useCallback(
    async (pageStart: number) => {
      if (mode === 'deep') {
        const params = new URLSearchParams({
          kind: kindParam,
          tag: getDeepTag(),
          sort: deepSort,
          start: String(pageStart),
          count: String(PAGE_SIZE),
        });
        const res = await fetch(`/api/douban/explore?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`深度片库请求失败: ${res.status}`);
        }
        const data = await res.json();
        return {
          list: (data.list ?? []) as DoubanItem[],
          total: (data.total ?? 500) as number,
        };
      }

      const data = await getDoubanCategories(getRequestParams(pageStart));
      if (data.code !== 200) {
        throw new Error(data.message || '获取数据失败');
      }
      return { list: data.list, total: undefined as number | undefined };
    },
    [mode, deepSort, kindParam, getDeepTag, getRequestParams]
  );

  const applyInitial = useCallback(async () => {
    try {
      setLoading(true);
      const { list, total } = await fetchList(0);
      dataRef.current = list;
      setDoubanData(list);
      setHasMore(
        total !== undefined ? list.length < total : list.length === PAGE_SIZE
      );
    } catch (err) {
      console.error(err);
      dataRef.current = [];
      setDoubanData([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [fetchList]);

  // 只在选择器准备好后才加载数据
  useEffect(() => {
    if (!selectorsReady) return;

    dataRef.current = [];
    setDoubanData([]);
    setCurrentPage(0);
    setHasMore(true);
    setIsLoadingMore(false);

    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    debounceTimeoutRef.current = setTimeout(() => {
      applyInitial();
    }, 100);

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [
    selectorsReady,
    type,
    primarySelection,
    secondarySelection,
    mode,
    deepSort,
    applyInitial,
  ]);

  // 单独处理 currentPage 变化（加载更多）
  useEffect(() => {
    if (currentPage <= 0) return;
    let cancelled = false;

    const fetchMoreData = async () => {
      try {
        setIsLoadingMore(true);
        const { list, total } = await fetchList(currentPage * PAGE_SIZE);
        if (cancelled) return;

        const merged = dedupeById([...dataRef.current, ...list]);
        dataRef.current = merged;
        setDoubanData(merged);
        setHasMore(
          total !== undefined ? merged.length < total : list.length === PAGE_SIZE
        );
      } catch (err) {
        console.error(err);
      } finally {
        if (!cancelled) setIsLoadingMore(false);
      }
    };

    fetchMoreData();

    return () => {
      cancelled = true;
    };
  }, [currentPage, fetchList]);

  // 设置滚动监听
  useEffect(() => {
    if (!hasMore || isLoadingMore || loading) return;
    if (!loadingRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore) {
          setCurrentPage((prev) => prev + 1);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(loadingRef.current);
    observerRef.current = observer;

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [hasMore, isLoadingMore, loading]);

  // 处理选择器变化
  const handlePrimaryChange = useCallback(
    (value: string) => {
      if (value !== primarySelection) {
        setLoading(true);
        setPrimarySelection(value);
      }
    },
    [primarySelection]
  );

  const handleSecondaryChange = useCallback(
    (value: string) => {
      if (value !== secondarySelection) {
        setLoading(true);
        setSecondarySelection(value);
      }
    },
    [secondarySelection]
  );

  const getPageTitle = () => {
    return type === 'movie' ? '电影' : type === 'tv' ? '电视剧' : '综艺';
  };

  const getActivePath = () => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);

    const queryString = params.toString();
    const activePath = `/douban${queryString ? `?${queryString}` : ''}`;
    return activePath;
  };

  return (
    <PageLayout activePath={getActivePath()}>
      <div className='overflow-visible px-4 py-4 sm:px-10 sm:py-8'>
        {/* 页面标题和选择器 */}
        <div className='mb-6 space-y-4 sm:mb-8 sm:space-y-6'>
          {/* 页面标题 */}
          <div>
            <h1 className='mb-1 text-2xl font-bold text-gray-800 dark:text-gray-200 sm:mb-2 sm:text-3xl'>
              {getPageTitle()}
            </h1>
            <p className='text-sm text-gray-600 dark:text-gray-400 sm:text-base'>
              {mode === 'hot'
                ? '来自豆瓣的精选内容（每个分类约 40～50 部）'
                : '豆瓣深度片库：按分类翻全部条目，最多 500 部，含早年老片'}
            </p>
          </div>

          {/* 数据源切换 */}
          <div className='flex flex-wrap items-center gap-3'>
            <CapsuleSwitch
              options={[
                { label: '豆瓣精选', value: 'hot' },
                { label: '深度片库', value: 'deep' },
              ]}
              active={mode}
              onChange={(value) => setMode(value as 'hot' | 'deep')}
            />

            {mode === 'deep' && (
              <div className='flex flex-wrap items-center gap-1.5'>
                {DEEP_SORTS.map((item) => (
                  <button
                    key={item.value}
                    type='button'
                    onClick={() =>
                      setDeepSort(item.value as 'T' | 'S' | 'R' | 'U')
                    }
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      deepSort === item.value
                        ? 'border-green-500 bg-green-500/10 text-green-600 dark:text-green-400'
                        : 'border-gray-300 text-gray-500 hover:border-green-400 hover:text-green-600 dark:border-gray-600 dark:text-gray-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 选择器组件 */}
          <div className='rounded-2xl border border-gray-200/30 bg-white/60 p-4 backdrop-blur-sm dark:border-gray-700/30 dark:bg-gray-800/40 sm:p-6'>
            <DoubanSelector
              type={type as 'movie' | 'tv' | 'show'}
              primarySelection={primarySelection}
              secondarySelection={secondarySelection}
              onPrimaryChange={handlePrimaryChange}
              onSecondaryChange={handleSecondaryChange}
            />
          </div>
        </div>

        {/* 内容展示区域 */}
        <div className='mx-auto mt-8 max-w-[95%] overflow-visible'>
          {/* 内容网格 */}
          <div className='grid grid-cols-3 gap-x-2 gap-y-12 px-0 sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))] sm:gap-x-8 sm:gap-y-20 sm:px-2'>
            {loading || !selectorsReady
              ? skeletonData.map((index) => <DoubanCardSkeleton key={index} />)
              : doubanData.map((item, index) => (
                  <div key={`${item.id}-${index}`} className='w-full'>
                    <VideoCard
                      from='douban'
                      title={item.title}
                      poster={item.poster}
                      douban_id={item.id}
                      rate={item.rate}
                      year={item.year}
                      type={type === 'movie' ? 'movie' : ''}
                    />
                  </div>
                ))}
          </div>

          {/* 加载更多指示器 */}
          {hasMore && !loading && (
            <div
              ref={(el) => {
                if (el && el.offsetParent !== null) {
                  (
                    loadingRef as React.MutableRefObject<HTMLDivElement | null>
                  ).current = el;
                }
              }}
              className='mt-12 flex justify-center py-8'
            >
              {isLoadingMore && (
                <div className='flex items-center gap-2'>
                  <div className='h-6 w-6 animate-spin rounded-full border-b-2 border-green-500'></div>
                  <span className='text-gray-600'>加载中...</span>
                </div>
              )}
            </div>
          )}

          {/* 没有更多数据提示 */}
          {!hasMore && doubanData.length > 0 && (
            <div className='py-8 text-center text-gray-500'>
              {mode === 'hot'
                ? '精选内容已到底，切到「深度片库」可以继续往后翻'
                : '已加载全部内容'}
            </div>
          )}

          {/* 空状态 */}
          {!loading && doubanData.length === 0 && (
            <div className='py-8 text-center text-gray-500'>暂无相关内容</div>
          )}
        </div>
      </div>
    </PageLayout>
  );
}

export default function DoubanPage() {
  return (
    <Suspense>
      <DoubanPageClient />
    </Suspense>
  );
}
