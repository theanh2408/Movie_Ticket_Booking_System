import { useCallback, useEffect, useMemo, useState } from 'react';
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
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import { validateCinemaForm, validateRoomForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

function normalizeCinemaStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'OPENED' || s === 'OPEN' || s === 'ACTIVE') return 'ACTIVE';
  return 'CLOSED';
}

function normalizeRoomStatus(status) {
  const s = String(status || '').toUpperCase();
  return s === 'ACTIVE' ? 'ACTIVE' : 'MAINTENANCE';
}

export const ManageRooms = () => {
  const { role, assignedCinemaId } = useAdminAuth();
  const { success, error: toastError, warning } = useToast();

  const canManageRooms = role === 'ADMIN' || role === 'MANAGER';
  const isAdmin = role === 'ADMIN';
  const [activeTab, setActiveTab] = useState('rooms');

  const [cinemas, setCinemas] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [activeRoomSeats, setActiveRoomSeats] = useState([]);
  const [loading, setLoading] = useState(true);

  const [cinemaFilter, setCinemaFilter] = useState(
    !isAdmin && assignedCinemaId ? String(assignedCinemaId) : 'ALL'
  );
  const [searchRoom, setSearchRoom] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [seatMapModalOpen, setSeatMapModalOpen] = useState(false);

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

  const loadRoomsAndCinemas = useCallback(async () => {
    setLoading(true);
    try {
      const cinemasRes = await adminApi.getCinemas();
      const normCinemas = (Array.isArray(cinemasRes) ? cinemasRes : []).map((c) => ({
        CinemaID: c.cinemaId,
        CinemaName: c.cinemaName || '',
        Address: c.address || '',
        Status: normalizeCinemaStatus(c.status),
      }));
      setCinemas(normCinemas);

      let rawRooms = [];
      if (canManageRooms) {
        const roomsRes = await adminApi.getRooms({ page: 1, pageSize: 100 });
        rawRooms = Array.isArray(roomsRes?.items) ? roomsRes.items : [];
      } else if (assignedCinemaId) {
        const pubRes = await adminApi.getPublicCinemaRooms(assignedCinemaId);
        rawRooms = Array.isArray(pubRes?.data) ? pubRes.data : Array.isArray(pubRes) ? pubRes : [];
      }

      const normRooms = rawRooms.map((r) => ({
        RoomID: r.roomId,
        RoomName: r.roomName || '',
        CinemaID: r.cinemaId ?? assignedCinemaId,
        CinemaName: r.cinemaName || normCinemas.find((c) => c.CinemaID === r.cinemaId)?.CinemaName || '—',
        Status: normalizeRoomStatus(r.status),
        totalSeats: r.seatCount ?? 0,
        maintenanceCount: 0,
        activeFutureShowtimes: 0,
      }));
      setRooms(normRooms);
      setSelectedRoomId((prev) => {
        if (prev && normRooms.some((r) => r.RoomID === prev)) return prev;
        return normRooms[0]?.RoomID || null;
      });
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải danh sách rạp và phòng chiếu.'));
    } finally {
      setLoading(false);
    }
  }, [assignedCinemaId, canManageRooms, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadRoomsAndCinemas();
    }, 0);
    return () => clearTimeout(id);
  }, [loadRoomsAndCinemas]);

  const effectiveCinemaFilter =
    !isAdmin && assignedCinemaId ? String(assignedCinemaId) : cinemaFilter;

  const enrichedRooms = useMemo(() => {
    return rooms
      .filter((r) =>
        effectiveCinemaFilter === 'ALL' ? true : r.CinemaID === Number(effectiveCinemaFilter)
      )
      .filter((r) =>
        searchRoom.trim()
          ? r.RoomName.toLowerCase().includes(searchRoom.trim().toLowerCase())
          : true
      );
  }, [effectiveCinemaFilter, rooms, searchRoom]);

  const activeRoom = useMemo(
    () => enrichedRooms.find((r) => r.RoomID === selectedRoomId) || enrichedRooms[0] || null,
    [enrichedRooms, selectedRoomId]
  );

  const loadRoomSeatMap = useCallback(async (roomId) => {
    if (!roomId || !canManageRooms) {
      setActiveRoomSeats([]);
      return;
    }
    try {
      const seatMap = await adminApi.getRoomSeatMap(roomId);
      const flattened = (seatMap?.rows || []).flatMap((rowObj) =>
        (rowObj.seats || []).map((s) => ({
          SeatID: s.seatId,
          RoomID: seatMap.roomId,
          Row: s.row || rowObj.row,
          Column: Number(s.column) || s.column,
          SeatCode: s.seatCode,
          isMaintenance: false,
        }))
      );
      setActiveRoomSeats(flattened);
    } catch {
      setActiveRoomSeats([]);
    }
  }, [canManageRooms]);

  useEffect(() => {
    const id = setTimeout(() => {
      if (activeRoom?.RoomID) {
        loadRoomSeatMap(activeRoom.RoomID);
      } else {
        setActiveRoomSeats([]);
      }
    }, 0);
    return () => clearTimeout(id);
  }, [activeRoom?.RoomID, loadRoomSeatMap]);

  const openCreateRoom = () => {
    setEditingRoom(null);
    setRoomForm({
      CinemaID:
        !isAdmin && assignedCinemaId
          ? String(assignedCinemaId)
          : String(cinemas[0]?.CinemaID || ''),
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
    const uniqueRows = new Set(activeRoomSeats.map((s) => s.Row)).size || 5;
    const uniqueCols = new Set(activeRoomSeats.map((s) => s.Column)).size || 8;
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

  const handleSubmitRoom = async (e) => {
    e.preventDefault();
    const allowMatrixEdit = !editingRoom || editingRoom.activeFutureShowtimes === 0;
    const errs = validateRoomForm(
      { ...roomForm, allowMatrixEdit },
      rooms,
      editingRoom?.RoomID || null
    );
    setRoomTouched({ CinemaID: true, RoomName: true, rowsCount: true, colsCount: true });
    setRoomErrors(errs);
    setRoomSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    try {
      const apiStatus = roomForm.Status === 'ACTIVE' ? 'Active' : 'Inactive';
      if (editingRoom) {
        await adminApi.updateRoom(editingRoom.RoomID, {
          roomName: roomForm.RoomName.trim(),
          status: apiStatus,
        });
        if (allowMatrixEdit && roomForm.rebuildMatrix) {
          await adminApi.bulkCreateSeats(editingRoom.RoomID, {
            rowCount: Number(roomForm.rowsCount) || 5,
            seatsPerRow: Number(roomForm.colsCount) || 8,
          });
        }
        success('Cập nhật phòng chiếu thành công.');
      } else {
        const created = await adminApi.createRoom({
          roomName: roomForm.RoomName.trim(),
          cinemaId: Number(roomForm.CinemaID),
          status: apiStatus,
        });
        await adminApi.bulkCreateSeats(created.roomId, {
          rowCount: Number(roomForm.rowsCount) || 5,
          seatsPerRow: Number(roomForm.colsCount) || 8,
        });
        setSelectedRoomId(created.roomId);
        success('Tạo phòng chiếu và sơ đồ ghế thành công.');
      }
      setRoomModalOpen(false);
      await loadRoomsAndCinemas();
      if (editingRoom) {
        await loadRoomSeatMap(editingRoom.RoomID);
      }
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu phòng chiếu.'));
    }
  };

  const handleConfirmDeleteRoom = async () => {
    if (!deleteRoomTarget) return;
    try {
      await adminApi.deleteRoom(deleteRoomTarget.RoomID);
      success(`Đã xóa phòng "${deleteRoomTarget.RoomName}".`);
      if (selectedRoomId === deleteRoomTarget.RoomID) {
        setSelectedRoomId(null);
      }
      await loadRoomsAndCinemas();
    } catch (err) {
      warning(getApiErrorMessage(err, 'Không thể xóa phòng chiếu này.'));
    } finally {
      setDeleteRoomTarget(null);
    }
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

  const handleSubmitCinema = async (e) => {
    e.preventDefault();
    const errs = validateCinemaForm(cinemaForm, cinemas, editingCinema?.CinemaID || null);
    setCinemaErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      const payload = {
        cinemaName: cinemaForm.CinemaName.trim(),
        address: cinemaForm.Address.trim(),
        status: cinemaForm.Status === 'ACTIVE' ? 'Opened' : 'Closed',
      };
      if (editingCinema) {
        await adminApi.updateCinema(editingCinema.CinemaID, payload);
        success('Cập nhật rạp thành công.');
      } else {
        await adminApi.createCinema(payload);
        success('Thêm rạp mới thành công.');
      }
      setCinemaModalOpen(false);
      await loadRoomsAndCinemas();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu thông tin rạp.'));
    }
  };

  return (
    <AdminLayout
      title="Quản lý Rạp, Phòng chiếu & Sơ đồ ghế"
      subtitle={
        isAdmin
          ? 'Cấu hình rạp, phòng chiếu và ma trận ghế toàn hệ thống'
          : role === 'MANAGER'
            ? 'Quản lý phòng chiếu và sơ đồ ghế trong rạp bạn phụ trách'
            : 'Tra cứu phòng chiếu và sơ đồ ghế vật lý (Chế độ Chỉ đọc)'
      }
    >
      {/* Tabs & Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-2xl border border-gray-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('rooms')}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm transition-colors cursor-pointer admin-focus-ring ${
              activeTab === 'rooms'
                ? 'bg-[#005198]/10 text-[#005198] font-medium'
                : 'text-gray-500 font-medium hover:bg-gray-50 hover:text-gray-900'
            }`}
          >
            Phòng chiếu & Sơ đồ ghế
          </button>
          <PermissionGate allowedRoles={['ADMIN']}>
            <button
              type="button"
              onClick={() => setActiveTab('cinemas')}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm transition-colors cursor-pointer admin-focus-ring ${
                activeTab === 'cinemas'
                  ? 'bg-[#005198]/10 text-[#005198] font-medium'
                  : 'text-gray-500 font-medium hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              Rạp ({loading ? '...' : cinemas.length})
            </button>
          </PermissionGate>
        </div>

        <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
          {activeTab === 'rooms' ? (
            <button
              type="button"
              onClick={openCreateRoom}
              className="inline-flex items-center gap-2 rounded-xl bg-[#005198] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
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
              className="inline-flex items-center gap-2 rounded-xl bg-[#005198] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_business
              </span>
              <span>Thêm rạp</span>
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
              aria-label="Chọn rạp"
              disabled={!isAdmin}
              value={effectiveCinemaFilter}
              onChange={(e) => setCinemaFilter(e.target.value)}
              className={`${adminInputClasses(false, !isAdmin)} w-auto py-2 text-xs`}
            >
              {isAdmin && <option value="ALL">Tất cả rạp</option>}
              {cinemas.map((c) => (
                <option key={c.CinemaID} value={String(c.CinemaID)}>
                  {c.CinemaName}
                </option>
              ))}
            </select>
          </FilterBar>

          <DataTable
            rowKey="RoomID"
            pageSize={6}
            data={enrichedRooms}
            onRowClick={(r) => setSelectedRoomId(r.RoomID)}
            columns={[
              {
                key: 'RoomName',
                label: 'Phòng chiếu',
                headerClassName: 'w-[28%] px-4 sm:px-5',
                cellClassName: 'w-[28%] px-4 sm:px-5',
                render: (row) => (
                  <p
                    className={`font-headline font-semibold ${
                      activeRoom?.RoomID === row.RoomID ? 'text-[#005198]' : 'text-gray-900'
                    }`}
                  >
                    {row.RoomName}
                  </p>
                ),
              },
              {
                key: 'CinemaName',
                label: 'Rạp',
                headerClassName: 'w-[26%] px-4',
                cellClassName: 'w-[26%] px-4 text-gray-700',
                render: (row) => <span>{row.CinemaName}</span>,
              },
              {
                key: 'totalSeats',
                label: 'Số ghế',
                align: 'center',
                headerClassName: 'w-[14%] px-4',
                cellClassName: 'w-[14%] px-4',
                render: (row) => (
                  <span className="text-xs text-gray-700">
                    <strong className="text-gray-900">{row.totalSeats}</strong> ghế
                    {row.maintenanceCount > 0 && (
                      <span className="block text-[10px] text-amber-700">
                        {row.maintenanceCount} bảo trì
                      </span>
                    )}
                  </span>
                ),
              },
              {
                key: 'Status',
                label: 'Trạng thái',
                align: 'center',
                headerClassName: 'w-[16%] px-4',
                cellClassName: 'w-[16%] px-4',
                render: (row) => <StatusBadge status={row.Status} size="xs" />,
              },
              {
                key: 'actions',
                label: 'Thao tác',
                align: 'right',
                headerClassName: 'w-[16%] px-4 sm:px-5',
                cellClassName: 'w-[16%] px-4 sm:px-5',
                render: (row) => (
                  <div
                    className="inline-flex items-center justify-end gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRoomId(row.RoomID);
                            setSeatMapModalOpen(true);
                          }}
                          title="Xem sơ đồ ghế"
                          aria-label={`Xem sơ đồ ghế ${row.RoomName}`}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer admin-focus-ring"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            grid_view
                          </span>
                        </button>
                        <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
                          <button
                            type="button"
                            onClick={() => openEditRoom(row)}
                            title="Sửa phòng"
                            className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors cursor-pointer admin-focus-ring"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              edit
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteRoomTarget(row)}
                            title="Xóa phòng"
                            className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer admin-focus-ring"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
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
      ) : (
        /* ADMIN-ONLY CINEMA MANAGEMENT TAB */
        <DataTable
          rowKey="CinemaID"
          data={cinemas.map((c) => ({
            ...c,
            roomsCount: rooms.filter((r) => r.CinemaID === c.CinemaID).length,
          }))}
          columns={[
            { key: 'CinemaID', label: 'ID', render: (r) => <span className="text-gray-700">#{r.CinemaID}</span> },
            {
              key: 'CinemaName',
              label: 'Tên rạp',
              sortable: true,
              render: (r) => <span className="font-headline font-semibold text-gray-900">{r.CinemaName}</span>,
            },
            { key: 'Address', label: 'Địa chỉ' },
            {
              key: 'roomsCount',
              label: 'Số phòng',
              align: 'center',
              render: (r) => <span className="text-gray-700">{r.roomsCount} phòng</span>,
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
                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-[#005198] hover:bg-[#005198]/10 hover:border-[#005198]/30 transition-colors cursor-pointer"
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
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="room-crud-form"
              className="rounded-xl bg-[#005198] px-5 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] cursor-pointer"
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
              CinemaID: 'Rạp',
              RoomName: 'Tên phòng',
              rowsCount: 'Số hàng ghế',
              colsCount: 'Số cột ghế',
            }}
            submitCount={roomSubmitCount}
          />

          <FormField
            id="CinemaID"
            label="Rạp trực thuộc"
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
              {cinemas.map((c) => (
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
                setRoomForm((p) => ({ ...p, RoomName: val }));
              }}
              onBlur={() => {
                setRoomTouched((p) => ({ ...p, RoomName: true }));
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
            <div className="rounded-xl border border-amber-200/70 bg-amber-50 p-3 text-xs text-amber-800 flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0" aria-hidden="true">
                warning
              </span>
              <span>
                Phòng đang có <strong>{editingRoom.activeFutureShowtimes} suất chiếu mở bán</strong>. Không thể thay đổi kích thước Hàng x Cột; chỉ có thể đánh dấu bảo trì từng ghế trên sơ đồ.
              </span>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-gray-200 bg-gray-50/70 p-3.5">
              {editingRoom && (
                <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomForm.rebuildMatrix}
                    onChange={(e) =>
                      setRoomForm((p) => ({ ...p, rebuildMatrix: e.target.checked }))
                    }
                    className="size-4 accent-[#005198] rounded"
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
        title={editingCinema ? 'Cập nhật Rạp' : 'Thêm Rạp Mới'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCinemaModalOpen(false)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="cinema-crud-form"
              className="rounded-xl bg-[#005198] px-5 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] cursor-pointer"
            >
              Lưu rạp
            </button>
          </>
        }
      >
        <form id="cinema-crud-form" onSubmit={handleSubmitCinema} noValidate className="space-y-4">
          <FormField id="CinemaName" label="Tên rạp" required error={cinemaErrors.CinemaName}>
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

      <FormModal
        isOpen={seatMapModalOpen && Boolean(activeRoom)}
        onClose={() => setSeatMapModalOpen(false)}
        title={activeRoom ? `Sơ đồ ghế: ${activeRoom.RoomName}` : 'Sơ đồ ghế'}
        subtitle={
          activeRoom
            ? `${activeRoom.CinemaName} · ${activeRoom.totalSeats} ghế vật lý`
            : ''
        }
        size="xl"
        footer={
          <button
            type="button"
            onClick={() => setSeatMapModalOpen(false)}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            Đóng
          </button>
        }
      >
        {activeRoom && (
          <SeatMapGrid
            seats={activeRoomSeats}
            mode="readonly"
            showPriceInTooltip={false}
            showBookingLegend={false}
          />
        )}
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
