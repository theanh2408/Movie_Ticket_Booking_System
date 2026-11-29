import { useMemo, useState } from 'react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { PermissionGate } from '../../components/admin/PermissionGate';
import { DataTable } from '../../components/admin/DataTable';
import { FilterBar } from '../../components/admin/FilterBar';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { SeatMapGrid } from '../../components/admin/SeatMapGrid';
import { FormModal } from '../../components/admin/FormModal';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useAdminMock } from '../../context/adminMockContextValue';
import { useToast } from '../../context/toastContextValue';
import { getTodayISO } from '../../utils/adminFormatters';
import { validateCinemaForm, validateRoomForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

export const ManageRooms = () => {
  const { role, assignedCinemaId } = useAdminAuth();
  const {
    db,
    createCinema,
    updateCinema,
    createRoomWithSeats,
    updateRoom,
    deleteRoom,
    updateSeatConfig,
  } = useAdminMock();
  const { success, error: toastError, warning } = useToast();

  const canManageRooms = role === 'ADMIN' || role === 'MANAGER';
  const isAdmin = role === 'ADMIN';
  const [activeTab, setActiveTab] = useState('rooms');

  const [cinemaFilter, setCinemaFilter] = useState(
    !isAdmin && assignedCinemaId ? String(assignedCinemaId) : 'ALL'
  );
  const [searchRoom, setSearchRoom] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState(() => {
    if (!isAdmin && assignedCinemaId) {
      const first = db.rooms.find((r) => r.CinemaID === Number(assignedCinemaId));
      return first?.RoomID || null;
    }
    return db.rooms[0]?.RoomID || null;
  });

  // Room Modal State
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [roomForm, setRoomForm] = useState({
    CinemaID: '',
    RoomName: '',
    Status: 'ACTIVE',
    rowsCount: '5',
    colsCount: '8',
    rebuildMatrix: false,
  });
  const [roomTouched, setRoomTouched] = useState({});
  const [roomErrors, setRoomErrors] = useState({});
  const [roomSubmitCount, setRoomSubmitCount] = useState(0);

  // Cinema Modal State (Admin only)
  const [cinemaModalOpen, setCinemaModalOpen] = useState(false);
  const [editingCinema, setEditingCinema] = useState(null);
  const [cinemaForm, setCinemaForm] = useState({
    CinemaName: '',
    Address: '',
    Status: 'ACTIVE',
  });
  const [cinemaErrors, setCinemaErrors] = useState({});
  const [deleteRoomTarget, setDeleteRoomTarget] = useState(null);

  const effectiveCinemaFilter =
    !isAdmin && assignedCinemaId ? String(assignedCinemaId) : cinemaFilter;

  const enrichedRooms = useMemo(() => {
    const today = getTodayISO();
    return db.rooms
      .filter((r) =>
        effectiveCinemaFilter === 'ALL' ? true : r.CinemaID === Number(effectiveCinemaFilter)
      )
      .filter((r) =>
        searchRoom.trim()
          ? r.RoomName.toLowerCase().includes(searchRoom.trim().toLowerCase())
          : true
      )
      .map((r) => {
        const cinema = db.cinemas.find((c) => c.CinemaID === r.CinemaID);
        const roomSeats = db.seats.filter((s) => s.RoomID === r.RoomID);
        const maintenanceCount = roomSeats.filter((s) => s.isMaintenance).length;
        const activeFutureShowtimes = db.showtimes.filter(
          (s) => s.RoomID === r.RoomID && s.Status === 'OPEN' && s.Date >= today
        ).length;
        return {
          ...r,
          CinemaName: cinema?.CinemaName || '—',
          totalSeats: roomSeats.length,
          maintenanceCount,
          activeFutureShowtimes,
        };
      });
  }, [db.cinemas, db.rooms, db.seats, db.showtimes, effectiveCinemaFilter, searchRoom]);

  const activeRoom = useMemo(
    () => enrichedRooms.find((r) => r.RoomID === selectedRoomId) || enrichedRooms[0] || null,
    [enrichedRooms, selectedRoomId]
  );

  const activeRoomSeats = useMemo(() => {
    if (!activeRoom) return [];
    return db.seats.filter((s) => s.RoomID === activeRoom.RoomID);
  }, [activeRoom, db.seats]);

  const handleSeatClick = (seat) => {
    if (!canManageRooms) return;
    const res = updateSeatConfig(seat.SeatID, { isMaintenance: !seat.isMaintenance });
    if (res.ok) {
      success(`${res.message} (${seat.Row}${seat.Column})`);
    } else {
      warning(res.message, 'Không thể bảo trì ghế');
    }
  };

  const openCreateRoom = () => {
    setEditingRoom(null);
    setRoomForm({
      CinemaID:
        !isAdmin && assignedCinemaId
          ? String(assignedCinemaId)
          : String(db.cinemas[0]?.CinemaID || ''),
      RoomName: '',
      Status: 'ACTIVE',
      rowsCount: '5',
      colsCount: '8',
      rebuildMatrix: false,
    });
    setRoomTouched({});
    setRoomErrors({});
    setRoomSubmitCount(0);
    setRoomModalOpen(true);
  };

  const openEditRoom = (room) => {
    setEditingRoom(room);
    const roomSeats = db.seats.filter((s) => s.RoomID === room.RoomID);
    const uniqueRows = new Set(roomSeats.map((s) => s.Row)).size || 5;
    const uniqueCols = new Set(roomSeats.map((s) => s.Column)).size || 8;
    setRoomForm({
      CinemaID: String(room.CinemaID),
      RoomName: room.RoomName,
      Status: room.Status,
      rowsCount: String(uniqueRows),
      colsCount: String(uniqueCols),
      rebuildMatrix: false,
    });
    setRoomTouched({});
    setRoomErrors({});
    setRoomSubmitCount(0);
    setRoomModalOpen(true);
  };

  const handleSubmitRoom = (e) => {
    e.preventDefault();
    const allowMatrixEdit = !editingRoom || editingRoom.activeFutureShowtimes === 0;
    const errs = validateRoomForm(
      { ...roomForm, allowMatrixEdit },
      db.rooms,
      editingRoom?.RoomID || null
    );
    setRoomTouched({ CinemaID: true, RoomName: true, rowsCount: true, colsCount: true });
    setRoomErrors(errs);
    setRoomSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const res = editingRoom
      ? updateRoom(editingRoom.RoomID, {
          ...roomForm,
          rebuildMatrix: allowMatrixEdit && roomForm.rebuildMatrix,
        })
      : createRoomWithSeats(roomForm);

    if (res.ok) {
      success(res.message);
      setRoomModalOpen(false);
    } else {
      toastError(res.message);
    }
  };

  const handleConfirmDeleteRoom = () => {
    if (!deleteRoomTarget) return;
    const res = deleteRoom(deleteRoomTarget.RoomID);
    if (res.ok) {
      success(res.message);
      if (selectedRoomId === deleteRoomTarget.RoomID) {
        setSelectedRoomId(null);
      }
    } else {
      warning(res.message);
    }
    setDeleteRoomTarget(null);
  };

  const openCinemaModal = (cinema = null) => {
    setEditingCinema(cinema);
    setCinemaForm(
      cinema
        ? { CinemaName: cinema.CinemaName, Address: cinema.Address, Status: cinema.Status }
        : { CinemaName: '', Address: '', Status: 'ACTIVE' }
    );
    setCinemaErrors({});
    setCinemaModalOpen(true);
  };

  const handleSubmitCinema = (e) => {
    e.preventDefault();
    const errs = validateCinemaForm(cinemaForm, db.cinemas, editingCinema?.CinemaID || null);
    setCinemaErrors(errs);
    if (Object.keys(errs).length > 0) return;
    const res = editingCinema
      ? updateCinema(editingCinema.CinemaID, cinemaForm)
      : createCinema(cinemaForm);
    if (res.ok) {
      success(res.message);
      setCinemaModalOpen(false);
    }
  };

  return (
    <AdminLayout
      title="Quản lý Rạp, Phòng chiếu & Sơ đồ ghế"
      subtitle={
        isAdmin
          ? 'Cấu hình cụm rạp, phòng chiếu và ma trận ghế toàn hệ thống'
          : role === 'MANAGER'
            ? 'Quản lý phòng chiếu và sơ đồ ghế trong rạp bạn phụ trách'
            : 'Tra cứu phòng chiếu và sơ đồ ghế vật lý (Chế độ Chỉ đọc)'
      }
    >
      {/* Tabs & Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-surface-low p-1">
          <button
            type="button"
            onClick={() => setActiveTab('rooms')}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer ${
              activeTab === 'rooms'
                ? 'bg-primary text-white shadow-glow-primary'
                : 'text-slate-300 hover:bg-surface-container'
            }`}
          >
            Phòng chiếu & Sơ đồ ghế
          </button>
          <PermissionGate allowedRoles={['ADMIN']}>
            <button
              type="button"
              onClick={() => setActiveTab('cinemas')}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer ${
                activeTab === 'cinemas'
                  ? 'bg-primary text-white shadow-glow-primary'
                  : 'text-slate-300 hover:bg-surface-container'
              }`}
            >
              Cụm rạp ({db.cinemas.length})
            </button>
          </PermissionGate>
        </div>

        <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
          {activeTab === 'rooms' ? (
            <button
              type="button"
              onClick={openCreateRoom}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-glow-primary hover:bg-primary-hover cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>Thêm phòng chiếu</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCinemaModal(null)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-glow-primary hover:bg-primary-hover cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_business
              </span>
              <span>Thêm cụm rạp</span>
            </button>
          )}
        </PermissionGate>
      </div>

      {activeTab === 'rooms' ? (
        <div className="space-y-5">
          <FilterBar
            searchValue={searchRoom}
            onSearchChange={setSearchRoom}
            searchPlaceholder="Tìm tên phòng chiếu..."
          >
            <select
              aria-label="Chọn cụm rạp"
              disabled={!isAdmin}
              value={effectiveCinemaFilter}
              onChange={(e) => setCinemaFilter(e.target.value)}
              className={`${adminInputClasses(false, !isAdmin)} w-auto py-2 text-xs`}
            >
              {isAdmin && <option value="ALL">Tất cả cụm rạp</option>}
              {db.cinemas.map((c) => (
                <option key={c.CinemaID} value={String(c.CinemaID)}>
                  {c.CinemaName}
                </option>
              ))}
            </select>
          </FilterBar>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Room List */}
            <div className="xl:col-span-5 space-y-3">
              <DataTable
                rowKey="RoomID"
                pageSize={6}
                data={enrichedRooms}
                onRowClick={(r) => setSelectedRoomId(r.RoomID)}
                columns={[
                  {
                    key: 'RoomName',
                    label: 'Phòng chiếu',
                    render: (row) => (
                      <div>
                        <p
                          className={`font-headline font-bold ${
                            activeRoom?.RoomID === row.RoomID ? 'text-secondary' : 'text-white'
                          }`}
                        >
                          {row.RoomName}
                        </p>
                        <p className="text-[11px] text-slate-400">{row.CinemaName}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'totalSeats',
                    label: 'Ghế',
                    align: 'center',
                    render: (row) => (
                      <span className="text-xs">
                        <strong>{row.totalSeats}</strong>
                        {row.maintenanceCount > 0 && (
                          <span className="block text-[10px] text-amber-300">
                            {row.maintenanceCount} bảo trì
                          </span>
                        )}
                      </span>
                    ),
                  },
                  {
                    key: 'Status',
                    label: 'Trạng thái',
                    render: (row) => <StatusBadge status={row.Status} size="xs" />,
                  },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (row) => (
                      <div
                        className="inline-flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedRoomId(row.RoomID)}
                          title="Xem sơ đồ ghế"
                          className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-slate-300 hover:text-white cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            grid_view
                          </span>
                        </button>
                        <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
                          <button
                            type="button"
                            onClick={() => openEditRoom(row)}
                            title="Sửa phòng"
                            className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-sky-300 hover:bg-surface-high cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              edit
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteRoomTarget(row)}
                            title="Xóa phòng"
                            className="rounded-lg border border-red-500/25 bg-red-950/30 p-1.5 text-red-300 hover:bg-red-900/40 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        </PermissionGate>
                      </div>
                    ),
                  },
                ]}
              />
            </div>

            {/* Interactive Seat Map Editor / Viewer */}
            <div className="xl:col-span-7 rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 space-y-4">
              {activeRoom ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <h2 className="font-headline text-base font-bold text-white">
                        Sơ đồ ghế: {activeRoom.RoomName}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {activeRoom.CinemaName} · {activeRoom.totalSeats} ghế vật lý
                      </p>
                    </div>
                    <StatusBadge status={activeRoom.Status} size="xs" />
                  </div>

                  {canManageRooms ? (
                    <div className="rounded-xl border border-white/10 bg-surface p-3 flex items-center gap-2 text-xs text-slate-300">
                      <span className="material-symbols-outlined text-[18px] text-amber-300 shrink-0" aria-hidden="true">
                        build
                      </span>
                      <span>
                        Chế độ cấu hình: Click trực tiếp vào từng ghế trên sơ đồ bên dưới để <strong>Bật/Tắt trạng thái Bảo trì / Hỏng</strong>.
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                      Chế độ chỉ đọc: Nhân viên có thể kiểm tra sơ đồ ghế & vị trí ghế bảo trì của phòng.
                    </div>
                  )}

                  <SeatMapGrid
                    seats={activeRoomSeats}
                    mode={canManageRooms ? 'editor' : 'readonly'}
                    onSeatClick={handleSeatClick}
                    showPriceInTooltip={false}
                  />
                </>
              ) : (
                <p className="text-xs text-slate-400 py-10 text-center">
                  Chọn một phòng chiếu để xem sơ đồ ghế.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ADMIN-ONLY CINEMA MANAGEMENT TAB */
        <DataTable
          rowKey="CinemaID"
          data={db.cinemas.map((c) => ({
            ...c,
            roomsCount: db.rooms.filter((r) => r.CinemaID === c.CinemaID).length,
          }))}
          columns={[
            { key: 'CinemaID', label: 'ID', render: (r) => `#${r.CinemaID}` },
            {
              key: 'CinemaName',
              label: 'Tên cụm rạp',
              sortable: true,
              render: (r) => <span className="font-headline font-bold text-white">{r.CinemaName}</span>,
            },
            { key: 'Address', label: 'Địa chỉ' },
            {
              key: 'roomsCount',
              label: 'Số phòng',
              align: 'center',
              render: (r) => <span>{r.roomsCount} phòng</span>,
            },
            {
              key: 'Status',
              label: 'Trạng thái',
              render: (r) => <StatusBadge status={r.Status} size="xs" />,
            },
            {
              key: 'actions',
              label: 'Thao tác',
              align: 'right',
              render: (r) => (
                <button
                  type="button"
                  onClick={() => openCinemaModal(r)}
                  className="rounded-lg border border-white/10 bg-surface-container px-2.5 py-1 text-xs text-sky-300 hover:bg-surface-high cursor-pointer"
                >
                  Chỉnh sửa
                </button>
              ),
            },
          ]}
        />
      )}

      {/* Room Form Modal */}
      <FormModal
        isOpen={roomModalOpen}
        onClose={() => setRoomModalOpen(false)}
        title={editingRoom ? `Cập nhật Phòng: ${editingRoom.RoomName}` : 'Thêm Phòng chiếu Mới'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRoomModalOpen(false)}
              className="rounded-xl border border-white/15 bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="room-crud-form"
              className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-glow-primary cursor-pointer"
            >
              {editingRoom ? 'Lưu phòng chiếu' : 'Tạo phòng & Sinh ghế'}
            </button>
          </>
        }
      >
        <form id="room-crud-form" onSubmit={handleSubmitRoom} noValidate className="space-y-4">
          <ErrorSummary
            errors={roomErrors}
            fieldLabels={{
              CinemaID: 'Cụm rạp',
              RoomName: 'Tên phòng',
              rowsCount: 'Số hàng ghế',
              colsCount: 'Số cột ghế',
            }}
            submitCount={roomSubmitCount}
          />

          <FormField
            id="CinemaID"
            label="Cụm rạp trực thuộc"
            required
            error={roomTouched.CinemaID ? roomErrors.CinemaID : ''}
          >
            <select
              id="CinemaID"
              disabled={!isAdmin}
              value={roomForm.CinemaID}
              onChange={(e) => setRoomForm((p) => ({ ...p, CinemaID: e.target.value }))}
              className={adminInputClasses(Boolean(roomErrors.CinemaID), !isAdmin)}
            >
              {db.cinemas.map((c) => (
                <option key={c.CinemaID} value={String(c.CinemaID)}>
                  {c.CinemaName}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            id="RoomName"
            label="Tên phòng chiếu"
            required
            error={roomTouched.RoomName ? roomErrors.RoomName : ''}
          >
            <input
              id="RoomName"
              type="text"
              value={roomForm.RoomName}
              onChange={(e) => {
                const val = e.target.value;
                const next = { ...roomForm, RoomName: val };
                setRoomForm(next);
                if (roomTouched.RoomName) {
                  setRoomErrors(validateRoomForm(next, db.rooms, editingRoom?.RoomID || null));
                }
              }}
              onBlur={() => {
                setRoomTouched((p) => ({ ...p, RoomName: true }));
                setRoomErrors(validateRoomForm(roomForm, db.rooms, editingRoom?.RoomID || null));
              }}
              placeholder="VD: Phòng chiếu 3"
              className={adminInputClasses(Boolean(roomTouched.RoomName && roomErrors.RoomName))}
            />
          </FormField>

          <FormField id="RoomStatus" label="Trạng thái phòng" required>
            <select
              id="RoomStatus"
              value={roomForm.Status}
              onChange={(e) => setRoomForm((p) => ({ ...p, Status: e.target.value }))}
              className={adminInputClasses()}
            >
              <option value="ACTIVE">Hoạt động (ACTIVE)</option>
              <option value="MAINTENANCE">Bảo trì (MAINTENANCE)</option>
            </select>
          </FormField>

          {editingRoom && editingRoom.activeFutureShowtimes > 0 ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                warning
              </span>
              <span>
                Phòng đang có <strong>{editingRoom.activeFutureShowtimes} suất chiếu mở bán</strong>. Không thể thay đổi kích thước Hàng x Cột; chỉ có thể đánh dấu bảo trì từng ghế trên sơ đồ.
              </span>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-white/10 bg-surface p-3.5">
              {editingRoom && (
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomForm.rebuildMatrix}
                    onChange={(e) =>
                      setRoomForm((p) => ({ ...p, rebuildMatrix: e.target.checked }))
                    }
                    className="size-4 accent-primary rounded"
                  />
                  <span>Tái tạo lại toàn bộ ma trận ghế của phòng này</span>
                </label>
              )}

              {(!editingRoom || roomForm.rebuildMatrix) && (
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    id="rowsCount"
                    label="Số hàng (1–15)"
                    required
                    error={roomErrors.rowsCount}
                  >
                    <input
                      id="rowsCount"
                      type="number"
                      value={roomForm.rowsCount}
                      onChange={(e) => setRoomForm((p) => ({ ...p, rowsCount: e.target.value }))}
                      className={adminInputClasses(Boolean(roomErrors.rowsCount))}
                    />
                  </FormField>
                  <FormField
                    id="colsCount"
                    label="Số cột (4–20)"
                    required
                    error={roomErrors.colsCount}
                  >
                    <input
                      id="colsCount"
                      type="number"
                      value={roomForm.colsCount}
                      onChange={(e) => setRoomForm((p) => ({ ...p, colsCount: e.target.value }))}
                      className={adminInputClasses(Boolean(roomErrors.colsCount))}
                    />
                  </FormField>
                </div>
              )}
            </div>
          )}
        </form>
      </FormModal>

      {/* Cinema Form Modal (Admin only) */}
      <FormModal
        isOpen={cinemaModalOpen}
        onClose={() => setCinemaModalOpen(false)}
        title={editingCinema ? 'Cập nhật Cụm rạp' : 'Thêm Cụm rạp Mới'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCinemaModalOpen(false)}
              className="rounded-xl border border-white/15 bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="cinema-crud-form"
              className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-glow-primary cursor-pointer"
            >
              Lưu cụm rạp
            </button>
          </>
        }
      >
        <form id="cinema-crud-form" onSubmit={handleSubmitCinema} noValidate className="space-y-4">
          <FormField id="CinemaName" label="Tên cụm rạp" required error={cinemaErrors.CinemaName}>
            <input
              id="CinemaName"
              type="text"
              value={cinemaForm.CinemaName}
              onChange={(e) => setCinemaForm((p) => ({ ...p, CinemaName: e.target.value }))}
              className={adminInputClasses(Boolean(cinemaErrors.CinemaName))}
            />
          </FormField>
          <FormField id="Address" label="Địa chỉ" required error={cinemaErrors.Address}>
            <input
              id="Address"
              type="text"
              value={cinemaForm.Address}
              onChange={(e) => setCinemaForm((p) => ({ ...p, Address: e.target.value }))}
              className={adminInputClasses(Boolean(cinemaErrors.Address))}
            />
          </FormField>
          <FormField id="CinemaStatus" label="Trạng thái" required>
            <select
              id="CinemaStatus"
              value={cinemaForm.Status}
              onChange={(e) => setCinemaForm((p) => ({ ...p, Status: e.target.value }))}
              className={adminInputClasses()}
            >
              <option value="ACTIVE">Hoạt động (ACTIVE)</option>
              <option value="MAINTENANCE">Bảo trì (MAINTENANCE)</option>
            </select>
          </FormField>
        </form>
      </FormModal>

      <ConfirmDialog
        isOpen={Boolean(deleteRoomTarget)}
        onClose={() => setDeleteRoomTarget(null)}
        onConfirm={handleConfirmDeleteRoom}
        variant="danger"
        title="Xác nhận xóa phòng chiếu"
        message={`Bạn có chắc chắn muốn xóa "${deleteRoomTarget?.RoomName}"? Nếu phòng đã có lịch chiếu, hệ thống sẽ từ chối xóa cứng.`}
        confirmLabel="Xóa phòng"
      />
    </AdminLayout>
  );
};

export default ManageRooms;
